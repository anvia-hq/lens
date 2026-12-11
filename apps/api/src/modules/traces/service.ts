import type { EvaluationResult, TraceReviewInput } from "@lens/contracts";
import {
  getSpan,
  getTrace,
  getTraceExpiration,
  getTraceSummary,
  insertEvaluations,
  listTraceFacets,
  listTraces,
  withActiveProjectWrite,
} from "@lens/db";
import type { ApiDependencies } from "../../utils/types.js";
import { traceReviewResult } from "./review.js";
import type { TraceRequest } from "./schema.js";

export function fetchTraces(deps: ApiDependencies, projectId: string, parsed: TraceRequest) {
  return listTraces(deps.clickhouse, projectId, {
    ...parsed.filters,
    page: parsed.page,
    pageSize: parsed.pageSize,
    sort: parsed.sort,
    order: parsed.order,
  });
}

export function fetchTraceFacets(deps: ApiDependencies, projectId: string, parsed: TraceRequest) {
  return listTraceFacets(deps.clickhouse, projectId, parsed.filters);
}

export type TracesServiceOverrides = {
  getTrace?: typeof getTrace;
};

export function fetchTrace(
  deps: ApiDependencies,
  projectId: string,
  traceId: string,
  overrides?: TracesServiceOverrides,
) {
  return (overrides?.getTrace ?? getTrace)(deps.clickhouse, projectId, traceId);
}

export function fetchSpan(
  deps: ApiDependencies,
  projectId: string,
  traceId: string,
  spanId: string,
) {
  return getSpan(deps.clickhouse, projectId, traceId, spanId);
}

export async function saveTraceReview(
  deps: ApiDependencies,
  projectId: string,
  traceId: string,
  input: TraceReviewInput,
  reviewer: { id: string; name: string },
): Promise<
  | { status: "not_found" }
  | { status: "project_deleting" }
  | {
      status: "saved";
      trace: NonNullable<Awaited<ReturnType<typeof getTraceSummary>>>;
      result: EvaluationResult;
    }
> {
  const trace = await getTraceSummary(deps.clickhouse, projectId, traceId);

  if (trace === undefined) return { status: "not_found" };

  const result = traceReviewResult({
    projectId,
    trace,
    expiresAt: await getTraceExpiration(deps.clickhouse, projectId, traceId),
    input,
    reviewer,
  });
  const written = await withActiveProjectWrite(deps.postgres.db, projectId, async () => {
    await insertEvaluations(deps.clickhouse, [result]);
    return true;
  });

  if (written !== true) return { status: "project_deleting" };

  return { status: "saved", trace, result };
}
