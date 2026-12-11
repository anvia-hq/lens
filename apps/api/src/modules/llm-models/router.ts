import { Hono } from "hono";
import { apiError, isUuidParam, jsonInput, requiredSession } from "../../middleware/http.js";
import { appMembership, canManage } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { modelPriceSchema, recalculationSchema, updateModelPriceSchema } from "./schema.js";
import {
  createOrganizationModelPrice,
  deleteOrganizationModelPrice,
  isUniqueViolation,
  listOrganizationModels,
  listOrganizationRecalculations,
  startOrganizationRecalculation,
  updateOrganizationModelPrice,
} from "./services.js";

export type LlmModelsRouterOverrides = {
  appMembership?: typeof appMembership;
};

export const createLlmModelsRouter = (
  deps: ApiDependencies,
  overrides?: LlmModelsRouterOverrides,
) => {
  const loadMembership = overrides?.appMembership ?? appMembership;
  return new Hono<AppEnv>()
    .get("/", async (c) => {
      const app = await loadMembership(deps.postgres.db, requiredSession(c).user.id);

      if (app === undefined) return apiError(c, 403, "forbidden", "Membership is required");

      return c.json(
        await listOrganizationModels(deps.postgres.db, deps.clickhouse, app.organization.id),
      );
    })
    .get("/recalculations", async (c) => {
      const app = await loadMembership(deps.postgres.db, requiredSession(c).user.id);

      if (app === undefined) return apiError(c, 403, "forbidden", "Membership is required");

      return c.json(await listOrganizationRecalculations(deps.postgres.db, app.organization.id));
    })
    .post(
      "/recalculations",
      jsonInput(
        recalculationSchema,
        "invalid_range",
        (error) => error.issues[0]?.message ?? "Invalid range",
      ),
      async (c) => {
        const session = requiredSession(c);
        const app = await loadMembership(deps.postgres.db, session.user.id);

        if (app === undefined) return apiError(c, 403, "forbidden", "Membership is required");

        if (!canManage(app.membership.role)) {
          return apiError(c, 403, "forbidden", "Admin access is required");
        }

        const parsed = c.req.valid("json");
        const outcome = await startOrganizationRecalculation(
          deps.postgres.db,
          app.organization.id,
          session.user.id,
          parsed,
        );

        if (outcome.status === "active") {
          return apiError(c, 409, "recalculation_active", "A recalculation is already active");
        }

        if (outcome.status === "no_prices") {
          return apiError(c, 400, "no_prices", "Configure at least one model price first");
        }

        if (outcome.status === "create_failed") {
          return apiError(c, 500, "create_failed", "Recalculation was not created");
        }

        return c.json({ id: outcome.id, status: outcome.recalculationStatus }, 202);
      },
    )
    .post("/", jsonInput(modelPriceSchema, "invalid_price", "Invalid model price"), async (c) => {
      const app = await loadMembership(deps.postgres.db, requiredSession(c).user.id);

      if (app === undefined) return apiError(c, 403, "forbidden", "Membership is required");

      if (!canManage(app.membership.role)) {
        return apiError(c, 403, "forbidden", "Admin access is required");
      }

      const parsed = c.req.valid("json");
      try {
        const created = await createOrganizationModelPrice(
          deps.postgres.db,
          app.organization.id,
          parsed,
        );
        return c.json(created, 201);
      } catch (error) {
        if (isUniqueViolation(error)) {
          return apiError(c, 409, "model_exists", "This model is already configured");
        }

        throw error;
      }
    })
    .patch(
      "/:modelId",
      jsonInput(updateModelPriceSchema, "invalid_price", "Invalid model price"),
      async (c) => {
        const app = await loadMembership(deps.postgres.db, requiredSession(c).user.id);

        if (app === undefined) return apiError(c, 403, "forbidden", "Membership is required");

        if (!canManage(app.membership.role)) {
          return apiError(c, 403, "forbidden", "Admin access is required");
        }

        const modelId = c.req.param("modelId");

        if (!isUuidParam(modelId)) return apiError(c, 404, "not_found", "Model price not found");

        const parsed = c.req.valid("json");
        const updated = await updateOrganizationModelPrice(
          deps.postgres.db,
          app.organization.id,
          modelId,
          parsed,
        );

        if (updated === undefined) return apiError(c, 404, "not_found", "Model price not found");

        return c.json(updated);
      },
    )
    .delete("/:modelId", async (c) => {
      const app = await loadMembership(deps.postgres.db, requiredSession(c).user.id);

      if (app === undefined) return apiError(c, 403, "forbidden", "Membership is required");

      if (!canManage(app.membership.role)) {
        return apiError(c, 403, "forbidden", "Admin access is required");
      }

      const modelId = c.req.param("modelId");

      if (!isUuidParam(modelId)) return apiError(c, 404, "not_found", "Model price not found");

      const deleted = await deleteOrganizationModelPrice(
        deps.postgres.db,
        app.organization.id,
        modelId,
      );

      if (deleted === undefined) return apiError(c, 404, "not_found", "Model price not found");

      return c.body(null, 204);
    });
};
