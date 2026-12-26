import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { projectMember } from "../../middleware/access.js";
import { apiError, queryInput } from "../../middleware/http.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { evaluationOverviewQuerySchema, evaluationQuerySchema } from "./schema.js";
import { fetchEvaluationFacets, fetchEvaluationOverview, fetchEvaluations } from "./service.js";

export const createEvaluationsRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>()
    .get(
      "/:projectId/evaluations",
      projectMember(deps),
      queryInput(evaluationQuerySchema),
      async (c) => {
        const projectId = c.req.param("projectId");
        const parsed = c.req.valid("query");
        return c.json(await fetchEvaluations(deps, projectId, parsed));
      },
    )
    .get(
      "/:projectId/evaluations/facets",
      projectMember(deps),
      queryInput(evaluationQuerySchema),
      async (c) => {
        const projectId = c.req.param("projectId");
        const parsed = c.req.valid("query");
        return c.json(await fetchEvaluationFacets(deps, projectId, parsed));
      },
    )
    .get(
      "/:projectId/evaluations/overview",
      projectMember(deps),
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
        const parsed = c.req.valid("query");
        return c.json(await fetchEvaluationOverview(deps, projectId, parsed));
      },
    );
