import { qualityGateInputSchema } from "@lens/contracts";
import { Hono } from "hono";
import { apiError, isUuidParam, jsonInput, requiredSession } from "../../middleware/http.js";
import { canManage, requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import {
  addQualityGate,
  editQualityGate,
  fetchQualityGate,
  fetchQualityGates,
  removeQualityGateWithDependentRules,
} from "./service.js";

export const createQualityGatesRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>()
    .get("/:projectId/quality-gates", async (c) => {
      const access = await accessFor(c, deps);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      return c.json({ items: await fetchQualityGates(deps, access.project.id) });
    })
    .post(
      "/:projectId/quality-gates",
      jsonInput(qualityGateInputSchema, "invalid_gate", "Invalid quality gate"),
      async (c) => {
        const access = await accessFor(c, deps);

        if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

        if (!canManage(access.role)) {
          return apiError(c, 403, "forbidden", "Admin access is required");
        }

        const parsed = c.req.valid("json");
        try {
          return c.json(await addQualityGate(deps, access.project.id, parsed), 201);
        } catch (error) {
          if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "23505"
          ) {
            return apiError(c, 409, "duplicate_gate", "A gate with this name already exists");
          }

          throw error;
        }
      },
    )
    .patch(
      "/:projectId/quality-gates/:gateId",
      jsonInput(qualityGateInputSchema, "invalid_gate", "Invalid quality gate"),
      async (c) => {
        const access = await accessFor(c, deps);

        if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

        if (!canManage(access.role)) {
          return apiError(c, 403, "forbidden", "Admin access is required");
        }

        const parsed = c.req.valid("json");
        const gateId = c.req.param("gateId");

        if (!isUuidParam(gateId)) return apiError(c, 404, "not_found", "Quality gate not found");

        const gate = await fetchQualityGate(deps, access.project.id, gateId);

        if (gate === undefined) return apiError(c, 404, "not_found", "Quality gate not found");

        try {
          return c.json(await editQualityGate(deps, access.project.id, gateId, parsed));
        } catch (error) {
          if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "23505"
          ) {
            return apiError(c, 409, "duplicate_gate", "A gate with this name already exists");
          }

          throw error;
        }
      },
    )
    .delete("/:projectId/quality-gates/:gateId", async (c) => {
      const access = await accessFor(c, deps);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      if (!canManage(access.role)) return apiError(c, 403, "forbidden", "Admin access is required");

      const gateId = c.req.param("gateId");

      if (!isUuidParam(gateId)) return apiError(c, 404, "not_found", "Quality gate not found");

      const deleted = await removeQualityGateWithDependentRules(deps, access.project.id, gateId);
      return deleted ? c.body(null, 204) : apiError(c, 404, "not_found", "Quality gate not found");
    });

async function accessFor(c: Parameters<typeof requiredSession>[0], deps: ApiDependencies) {
  return requireProjectAccess(
    deps.postgres.db,
    c.req.param("projectId") ?? "",
    requiredSession(c).user.id,
  );
}
