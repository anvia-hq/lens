import type { metricsRangeSchema } from "@lens/contracts";
import { queryMetrics } from "@lens/db";
import type { z } from "zod";
import type { ApiDependencies } from "../../utils/types.js";

export function fetchProjectMetrics(
  deps: ApiDependencies,
  projectId: string,
  range: z.output<typeof metricsRangeSchema>,
) {
  return queryMetrics(deps.clickhouse, projectId, range);
}
