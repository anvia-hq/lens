import { listRunFacets, listRuns } from "@lens/db";
import type { ApiDependencies } from "../../utils/types.js";
import type { RunRequest } from "./schema.js";

export type RunsServiceOverrides = {
  listRuns?: typeof listRuns;
  listRunFacets?: typeof listRunFacets;
};

export function fetchRuns(
  deps: ApiDependencies,
  projectId: string,
  parsed: RunRequest,
  overrides?: RunsServiceOverrides,
) {
  return (overrides?.listRuns ?? listRuns)(deps.clickhouse, projectId, {
    ...parsed.filters,
    page: parsed.page,
    pageSize: parsed.pageSize,
    sort: parsed.sort,
    order: parsed.order,
  });
}

export function fetchRunFacets(
  deps: ApiDependencies,
  projectId: string,
  parsed: RunRequest,
  overrides?: RunsServiceOverrides,
) {
  return (overrides?.listRunFacets ?? listRunFacets)(deps.clickhouse, projectId, parsed.filters);
}
