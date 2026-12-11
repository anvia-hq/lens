import { dataDeletionInputSchema } from "@lens/contracts";
import { Hono } from "hono";
import { apiError, jsonInput, requiredSession } from "../../middleware/http.js";
import { canManage, requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { createProjectDataDeletion, listProjectDataDeletions } from "./service.js";

export type DataDeletionsRouterOverrides = {
  requireProjectAccess?: typeof requireProjectAccess;
};

export const createDataDeletionsRouter = (
  deps: ApiDependencies,
  overrides?: DataDeletionsRouterOverrides,
) => {
  const checkAccess = overrides?.requireProjectAccess ?? requireProjectAccess;
  return new Hono<AppEnv>()
    .get("/:projectId/data-deletions", async (c) => {
      const projectId = c.req.param("projectId");
      const access = await checkAccess(deps.postgres.db, projectId, requiredSession(c).user.id);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      return c.json({ items: await listProjectDataDeletions(deps.postgres.db, projectId) });
    })
    .post(
      "/:projectId/data-deletions",
      jsonInput(dataDeletionInputSchema, "invalid_deletion", "Invalid data deletion request"),
      async (c) => {
        const projectId = c.req.param("projectId");
        const session = requiredSession(c);
        const access = await checkAccess(deps.postgres.db, projectId, session.user.id);

        if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

        if (!canManage(access.role)) {
          return apiError(c, 403, "forbidden", "Admin access is required");
        }

        if (access.project.state !== "active") {
          return apiError(c, 409, "project_deleting", "Project deletion is already in progress");
        }

        const input = c.req.valid("json");
        const created = await createProjectDataDeletion(
          deps.postgres.db,
          projectId,
          session.user.id,
          input,
        );
        return c.json(created, 202);
      },
    );
};
