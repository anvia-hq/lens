import { createApiKeySchema } from "@lens/contracts";
import { Hono } from "hono";
import { apiError, isUuidParam, jsonInput, requiredSession } from "../../middleware/http.js";
import { canManage, requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { createProjectApiKey, deleteProjectApiKey, listProjectApiKeys } from "./services.js";

export const createApiKeysRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>()
    .get("/:projectId/keys", async (c) => {
      const access = await requireProjectAccess(
        deps.postgres.db,
        c.req.param("projectId"),
        requiredSession(c).user.id,
      );

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      if (!canManage(access.role)) {
        return apiError(c, 403, "forbidden", "Admin access is required");
      }

      return c.json({ items: await listProjectApiKeys(deps.postgres.db, access.project.id) });
    })
    .post(
      "/:projectId/keys",
      jsonInput(createApiKeySchema, "invalid_key", "A key name is required"),
      async (c) => {
        const session = requiredSession(c);
        const access = await requireProjectAccess(
          deps.postgres.db,
          c.req.param("projectId"),
          session.user.id,
        );

        if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

        if (!canManage(access.role)) {
          return apiError(c, 403, "forbidden", "Admin access is required");
        }

        const { name } = c.req.valid("json");
        const created = await createProjectApiKey(
          deps.postgres.db,
          deps.config.INGESTION_KEY_PEPPER,
          { projectId: access.project.id, name, createdBy: session.user.id },
        );

        if (created === undefined) {
          return apiError(c, 500, "create_failed", "Ingestion key was not created");
        }

        return c.json(created, 201);
      },
    )
    .delete("/:projectId/keys/:keyId", async (c) => {
      const access = await requireProjectAccess(
        deps.postgres.db,
        c.req.param("projectId"),
        requiredSession(c).user.id,
      );

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      if (!canManage(access.role)) {
        return apiError(c, 403, "forbidden", "Admin access is required");
      }

      const keyId = c.req.param("keyId");

      if (!isUuidParam(keyId)) return apiError(c, 404, "not_found", "Ingestion key not found");

      await deleteProjectApiKey(deps.postgres.db, access.project.id, keyId);
      return c.body(null, 204);
    });
