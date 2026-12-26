import { Hono } from "hono";
import { projectMember } from "../../middleware/access.js";
import { queryInput } from "../../middleware/http.js";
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
    .get(
      "/:projectId/runs",
      projectMember(deps, checkAccess),
      queryInput(runQuerySchema),
      async (c) => {
        const projectId = c.req.param("projectId");
        const parsed = c.req.valid("query");
        const page = await fetchRuns(deps, projectId, parsed, overrides?.service);
        return c.json(page);
      },
    )
    .get(
      "/:projectId/runs/facets",
      projectMember(deps, checkAccess),
      queryInput(runQuerySchema),
      async (c) => {
        const projectId = c.req.param("projectId");
        const parsed = c.req.valid("query");
        return c.json(await fetchRunFacets(deps, projectId, parsed, overrides?.service));
      },
    );
};
