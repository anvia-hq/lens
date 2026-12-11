import { Hono } from "hono";
import { apiError, queryInput, requiredSession } from "../../middleware/http.js";
import { requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { runQuerySchema } from "./schema.js";
import { type RunsServiceOverrides, fetchRunFacets, fetchRuns } from "./service.js";

export type RunsRouterOverrides = {
  requireProjectAccess?: typeof requireProjectAccess;
  service?: RunsServiceOverrides;
};

export const createRunsRouter = (deps: ApiDependencies, overrides?: RunsRouterOverrides) => {
  const checkAccess = overrides?.requireProjectAccess ?? requireProjectAccess;
  return new Hono<AppEnv>()
    .get("/:projectId/runs", queryInput(runQuerySchema), async (c) => {
      const projectId = c.req.param("projectId");
      const access = await checkAccess(deps.postgres.db, projectId, requiredSession(c).user.id);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      const parsed = c.req.valid("query");
      const page = await fetchRuns(deps, projectId, parsed, overrides?.service);
      return c.json(page);
    })
    .get("/:projectId/runs/facets", queryInput(runQuerySchema), async (c) => {
      const projectId = c.req.param("projectId");
      const access = await checkAccess(deps.postgres.db, projectId, requiredSession(c).user.id);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      const parsed = c.req.valid("query");
      return c.json(await fetchRunFacets(deps, projectId, parsed, overrides?.service));
    });
};
