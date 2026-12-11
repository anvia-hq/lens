import type { MetricsRangePreset } from "@lens/contracts";
import { queryProjectInsights } from "@lens/db";
import type { ApiDependencies } from "../../utils/types.js";

export function fetchProjectInsights(
  deps: ApiDependencies,
  projectId: string,
  range: MetricsRangePreset,
  signal?: AbortSignal,
) {
  return queryProjectInsights(deps.clickhouse, projectId, range, new Date(), signal);
}
