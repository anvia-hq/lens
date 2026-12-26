import { dataDeletionInputSchema } from "@lens/contracts";
import { Hono } from "hono";
import { projectAdmin, projectMember } from "../../middleware/access.js";
import { apiError, jsonInput, requiredSession } from "../../middleware/http.js";
import { requireProjectAccess } from "../../utils/access.js";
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
    .get("/:projectId/data-deletions", projectMember(deps, checkAccess), async (c) => {
      const projectId = c.req.param("projectId");
      return c.json({ items: await listProjectDataDeletions(deps.postgres.db, projectId) });
    })
    .post(
      "/:projectId/data-deletions",
      projectAdmin(deps, checkAccess),
      jsonInput(dataDeletionInputSchema, "invalid_deletion", "Invalid data deletion request"),
      async (c) => {
        const projectId = c.req.param("projectId");
        const session = requiredSession(c);
        const access = c.get("access");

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
