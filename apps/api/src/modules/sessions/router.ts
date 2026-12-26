import { Hono } from "hono";
import { projectMember } from "../../middleware/access.js";
import { apiError, queryInput } from "../../middleware/http.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { sessionDetailQuerySchema, sessionQuerySchema } from "./schema.js";
import { querySessionDetail, querySessionFacets, querySessions } from "./service.js";

export const createSessionsRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>()
    .get("/:projectId/sessions", projectMember(deps), queryInput(sessionQuerySchema), async (c) => {
      const projectId = c.req.param("projectId");
      const parsed = c.req.valid("query");
      return c.json(await querySessions(deps, projectId, parsed));
    })
    .get(
      "/:projectId/sessions/facets",
      projectMember(deps),
      queryInput(sessionQuerySchema),
      async (c) => {
        const projectId = c.req.param("projectId");
        const parsed = c.req.valid("query");
        return c.json(await querySessionFacets(deps, projectId, parsed));
      },
    )
    .get(
      "/:projectId/sessions/:sessionId",
      projectMember(deps),
      queryInput(sessionDetailQuerySchema),
      async (c) => {
        const projectId = c.req.param("projectId");
        const parsed = c.req.valid("query");
        const session = await querySessionDetail(deps, projectId, c.req.param("sessionId"), parsed);
        return session === undefined
          ? apiError(c, 404, "not_found", "Session not found")
          : c.json(session);
      },
    );
