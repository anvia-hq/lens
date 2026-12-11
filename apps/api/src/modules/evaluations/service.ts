import { listEvaluationFacets, listEvaluations, queryEvaluationOverview } from "@lens/db";
import type { z } from "zod";
import type { ApiDependencies } from "../../utils/types.js";
import type { evaluationOverviewQuerySchema, EvaluationRequest } from "./schema.js";

type EvaluationOverviewRequest = z.output<typeof evaluationOverviewQuerySchema>;

export function fetchEvaluations(
  deps: ApiDependencies,
  projectId: string,
  parsed: EvaluationRequest,
) {
  return listEvaluations(deps.clickhouse, projectId, {
    ...parsed.filters,
    page: parsed.page,
    pageSize: parsed.pageSize,
    sort: parsed.sort,
    order: parsed.order,
  });
}

export function fetchEvaluationFacets(
  deps: ApiDependencies,
  projectId: string,
  parsed: EvaluationRequest,
) {
  return listEvaluationFacets(deps.clickhouse, projectId, parsed.filters);
}

export function fetchEvaluationOverview(
  deps: ApiDependencies,
  projectId: string,
  parsed: EvaluationOverviewRequest,
) {
  return queryEvaluationOverview(deps.clickhouse, projectId, parsed.range, new Date(), {
    suites: parsed.suites,
    metrics: parsed.metrics,
    outcomes: parsed.outcomes,
    environments: parsed.environments,
    releases: parsed.releases,
    sources: parsed.sources,
    traceId: parsed.traceId,
    search: parsed.search,
  });
}
