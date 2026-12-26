import { Hono } from "hono";
import { projectMember } from "../../middleware/access.js";
import { apiError } from "../../middleware/http.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { fetchEvaluationDatasetDetail, fetchEvaluationDatasets } from "./service.js";

export const createEvaluationDatasetsRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>()
    .get("/:projectId/evaluation-datasets/detail", projectMember(deps), async (c) => {
      const projectId = c.req.param("projectId");
      const name = c.req.query("name")?.trim();

      if (!name) return apiError(c, 400, "invalid_query", "Dataset name is required");

      const version = parseDatasetVersion(c.req.query("unversioned"), c.req.query("version"));
      const detail = await fetchEvaluationDatasetDetail(deps, projectId, name, version);
      return detail === undefined
        ? apiError(c, 404, "not_found", "Evaluation dataset was not found")
        : c.json(detail);
    })
    .get("/:projectId/evaluation-datasets", projectMember(deps), async (c) => {
      const projectId = c.req.param("projectId");
      const page = positiveInteger(c.req.query("page"), 1);
      const pageSize = pageSizeValue(c.req.query("pageSize"));
      const search = c.req.query("search")?.trim() || undefined;
      return c.json(await fetchEvaluationDatasets(deps, projectId, { page, pageSize, search }));
    });

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function pageSizeValue(value: string | undefined): 25 | 50 | 100 {
  const parsed = Number(value);
  return parsed === 50 || parsed === 100 ? parsed : 25;
}

function parseDatasetVersion(
  unversioned: string | undefined,
  versionQuery: string | undefined,
): string | null | undefined {
  if (unversioned === "1") return null;

  return versionQuery === undefined ? undefined : versionQuery.trim();
}
