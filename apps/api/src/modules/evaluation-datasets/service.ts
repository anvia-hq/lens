import { getEvaluationDatasetDetail, listEvaluationDatasets } from "@lens/db";
import type { ApiDependencies } from "../../utils/types.js";

export function fetchEvaluationDatasetDetail(
  deps: ApiDependencies,
  projectId: string,
  name: string,
  version: string | null | undefined,
) {
  return getEvaluationDatasetDetail(deps.clickhouse, projectId, name, version);
}

export function fetchEvaluationDatasets(
  deps: ApiDependencies,
  projectId: string,
  options: { page: number; pageSize: 25 | 50 | 100; search: string | undefined },
) {
  return listEvaluationDatasets(deps.clickhouse, projectId, options);
}
