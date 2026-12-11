import {
  getEvaluationRunDetail,
  getPublishedManagedDatasetCases,
  listEvaluationRunFacets,
  listEvaluationRuns,
} from "@lens/db";
import type { ApiDependencies } from "../../utils/types.js";
import type { RunRequest } from "./schema.js";

export function fetchEvaluationRuns(deps: ApiDependencies, projectId: string, query: RunRequest) {
  return listEvaluationRuns(deps.clickhouse, projectId, query);
}

export function fetchEvaluationRunFacets(
  deps: ApiDependencies,
  projectId: string,
  query: RunRequest,
) {
  return listEvaluationRunFacets(deps.clickhouse, projectId, query);
}

export type EvaluationRunDetailOverrides = {
  getEvaluationRunDetail?: typeof getEvaluationRunDetail;
  getPublishedManagedDatasetCases?: typeof getPublishedManagedDatasetCases;
};

export async function fetchHydratedEvaluationRunDetail(
  deps: ApiDependencies,
  projectId: string,
  runId: string,
  options: { page: number; signal?: AbortSignal },
  overrides?: EvaluationRunDetailOverrides,
) {
  const detail = await (overrides?.getEvaluationRunDetail ?? getEvaluationRunDetail)(
    deps.clickhouse,
    projectId,
    runId,
    options,
  );

  if (detail === undefined) return undefined;

  if (detail.run.datasetName === null || detail.run.datasetVersion === null) {
    return detail;
  }

  const caseIds = [
    ...new Set(detail.cases.flatMap((item) => (item.caseId === null ? [] : [item.caseId]))),
  ];

  if (caseIds.length === 0) return detail;

  const datasetItems = await (
    overrides?.getPublishedManagedDatasetCases ?? getPublishedManagedDatasetCases
  )(deps.postgres.db, projectId, detail.run.datasetName, detail.run.datasetVersion, caseIds);
  const items = new Map(datasetItems.map((item) => [item.id, item]));
  return {
    ...detail,
    cases: detail.cases.map((item) => ({
      ...item,
      datasetItem: item.caseId === null ? null : (items.get(item.caseId) ?? null),
    })),
  };
}
