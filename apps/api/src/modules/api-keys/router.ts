import { createApiKeySchema } from "@lens/contracts";
import { Hono } from "hono";
import { projectAdmin } from "../../middleware/access.js";
import { apiError, isUuidParam, jsonInput, requiredSession } from "../../middleware/http.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { createProjectApiKey, deleteProjectApiKey, listProjectApiKeys } from "./services.js";

export const createApiKeysRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>()
    .get("/:projectId/keys", projectAdmin(deps), async (c) => {
      const access = c.get("access");

      return c.json({ items: await listProjectApiKeys(deps.postgres.db, access.project.id) });
    })
    .post(
      "/:projectId/keys",
      projectAdmin(deps),
      jsonInput(createApiKeySchema, "invalid_key", "A key name is required"),
      async (c) => {
        const session = requiredSession(c);
        const access = c.get("access");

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
    .delete("/:projectId/keys/:keyId", projectAdmin(deps), async (c) => {
      const access = c.get("access");

      const keyId = c.req.param("keyId");

      if (!isUuidParam(keyId)) return apiError(c, 404, "not_found", "Ingestion key not found");

      await deleteProjectApiKey(deps.postgres.db, access.project.id, keyId);
      return c.body(null, 204);
    });
