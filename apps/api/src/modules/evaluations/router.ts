import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { apiError, queryInput, requiredSession } from "../../middleware/http.js";
import { requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { evaluationOverviewQuerySchema, evaluationQuerySchema } from "./schema.js";
import { fetchEvaluationFacets, fetchEvaluationOverview, fetchEvaluations } from "./service.js";

export const createEvaluationsRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>()
    .get("/:projectId/evaluations", queryInput(evaluationQuerySchema), async (c) => {
      const projectId = c.req.param("projectId");
      const access = await requireProjectAccess(
        deps.postgres.db,
        projectId,
        requiredSession(c).user.id,
      );

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      const parsed = c.req.valid("query");
      return c.json(await fetchEvaluations(deps, projectId, parsed));
    })
    .get("/:projectId/evaluations/facets", queryInput(evaluationQuerySchema), async (c) => {
      const projectId = c.req.param("projectId");
      const access = await requireProjectAccess(
        deps.postgres.db,
        projectId,
        requiredSession(c).user.id,
      );

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      const parsed = c.req.valid("query");
      return c.json(await fetchEvaluationFacets(deps, projectId, parsed));
    })
    .get(
      "/:projectId/evaluations/overview",
      zValidator("query", evaluationOverviewQuerySchema, (result, c) => {
        if (result.success) return;

        const issue = result.error.issues[0];

        if (issue?.path[0] === "range") {
          return apiError(c, 400, "invalid_range", "Range must be one of 24h, 7d, or 30d");
        }

        return apiError(c, 400, "invalid_query", issue?.message ?? "Invalid query");
      }),
      async (c) => {
        const projectId = c.req.param("projectId");
        const access = await requireProjectAccess(
          deps.postgres.db,
          projectId,
          requiredSession(c).user.id,
        );

        if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

        const parsed = c.req.valid("query");
        return c.json(await fetchEvaluationOverview(deps, projectId, parsed));
      },
    );
