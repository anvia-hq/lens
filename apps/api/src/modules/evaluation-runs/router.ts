import { Hono } from "hono";
import { apiError, queryInput, requiredSession } from "../../middleware/http.js";
import { requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { recordQualityGateAlert } from "../alerts/events.js";
import { checkEvaluationRuns } from "../quality-gates/check.js";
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
};

export const createEvaluationRunsRouter = (
  deps: ApiDependencies,
  overrides?: EvaluationRunsRouterOverrides,
) => {
  const checkAccess = overrides?.requireProjectAccess ?? requireProjectAccess;
  return new Hono<AppEnv>()
    .get("/:projectId/evaluation-runs/compare", async (c) => {
      const projectId = c.req.param("projectId");
      const access = await checkAccess(deps.postgres.db, projectId, requiredSession(c).user.id);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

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
      );

      if (!checked.ok) {
        return apiError(c, checked.error.status, checked.error.code, checked.error.message);
      }

      if (checked.comparison.gate !== null) {
        await recordQualityGateAlert(deps.postgres, deps.queues, deps.logger, projectId, {
          ...checked.comparison.gate,
          candidateRunId,
          baselineRunId,
        }).catch((error: unknown) =>
          deps.logger.warn({ err: error, projectId }, "failed to record gate alert"),
        );
      }

      return c.json(checked.comparison);
    })
    .get("/:projectId/evaluation-runs", queryInput(runQuerySchema), async (c) => {
      const projectId = c.req.param("projectId");
      const access = await checkAccess(deps.postgres.db, projectId, requiredSession(c).user.id);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      const parsed = c.req.valid("query");
      return c.json(await fetchEvaluationRuns(deps, projectId, parsed));
    })
    .get("/:projectId/evaluation-runs/facets", queryInput(runQuerySchema), async (c) => {
      const projectId = c.req.param("projectId");
      const access = await checkAccess(deps.postgres.db, projectId, requiredSession(c).user.id);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      const parsed = c.req.valid("query");
      return c.json(await fetchEvaluationRunFacets(deps, projectId, parsed));
    })
    .get("/:projectId/evaluation-runs/:runId", queryInput(runDetailQuerySchema), async (c) => {
      const projectId = c.req.param("projectId");
      const access = await checkAccess(deps.postgres.db, projectId, requiredSession(c).user.id);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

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
    });
};
