import { Hono } from "hono";
import { projectMember } from "../../middleware/access.js";
import { apiError, queryInput } from "../../middleware/http.js";
import { requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { type CheckEvaluationRunsOverrides, checkEvaluationRuns } from "../quality-gates/check.js";
import { runDetailQuerySchema, runQuerySchema } from "./schema.js";
import {
  type EvaluationRunDetailOverrides,
  fetchEvaluationRunFacets,
  fetchEvaluationRuns,
  fetchHydratedEvaluationRunDetail,
} from "./service.js";

export type EvaluationRunsRouterOverrides = {
  requireProjectAccess?: typeof requireProjectAccess;
  detail?: EvaluationRunDetailOverrides;
  check?: CheckEvaluationRunsOverrides;
};

export const createEvaluationRunsRouter = (
  deps: ApiDependencies,
  overrides?: EvaluationRunsRouterOverrides,
) => {
  const checkAccess = overrides?.requireProjectAccess ?? requireProjectAccess;
  return new Hono<AppEnv>()
    .get("/:projectId/evaluation-runs/compare", projectMember(deps, checkAccess), async (c) => {
      const projectId = c.req.param("projectId");
      const candidateRunId = c.req.query("candidateRunId")?.trim();
      const baselineRunId = c.req.query("baselineRunId")?.trim();

      if (!candidateRunId || !baselineRunId || candidateRunId === baselineRunId) {
        return apiError(c, 400, "invalid_comparison", "Two different run IDs are required");
      }

      const checked = await checkEvaluationRuns(
        deps.clickhouse,
        deps.postgres.db,
        projectId,
        { candidateRunId, baselineRunId },
        c.req.query("gateId")?.trim() || undefined,
        { signal: c.req.raw.signal },
        overrides?.check,
      );

      if (!checked.ok) {
        return apiError(c, checked.error.status, checked.error.code, checked.error.message);
      }

      return c.json(checked.comparison);
    })
    .get(
      "/:projectId/evaluation-runs",
      projectMember(deps, checkAccess),
      queryInput(runQuerySchema),
      async (c) => {
        const projectId = c.req.param("projectId");
        const parsed = c.req.valid("query");
        return c.json(await fetchEvaluationRuns(deps, projectId, parsed));
      },
    )
    .get(
      "/:projectId/evaluation-runs/facets",
      projectMember(deps, checkAccess),
      queryInput(runQuerySchema),
      async (c) => {
        const projectId = c.req.param("projectId");
        const parsed = c.req.valid("query");
        return c.json(await fetchEvaluationRunFacets(deps, projectId, parsed));
      },
    )
    .get(
      "/:projectId/evaluation-runs/:runId",
      projectMember(deps, checkAccess),
      queryInput(runDetailQuerySchema),
      async (c) => {
        const projectId = c.req.param("projectId");
        const detail = await fetchHydratedEvaluationRunDetail(
          deps,
          projectId,
          c.req.param("runId"),
          {
            page: c.req.valid("query").page,
            signal: c.req.raw.signal,
          },
          overrides?.detail,
        );

        if (detail === undefined) return apiError(c, 404, "not_found", "Evaluation run not found");

        return c.json(detail);
      },
    );
};
