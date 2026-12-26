import { metricsRangeSchema } from "@lens/contracts";
import { Hono } from "hono";
import { projectMember } from "../../middleware/access.js";
import { apiError } from "../../middleware/http.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { fetchProjectMetrics } from "./service.js";

export const createMetricsRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>().get("/:projectId/metrics", projectMember(deps), async (c) => {
    const projectId = c.req.param("projectId");
    const range = metricsRangeSchema.safeParse(c.req.query("range") ?? "24h");

    if (!range.success) {
      return apiError(c, 400, "invalid_range", "Range must be one of 24h, 7d, or 30d");
    }

    return c.json(await fetchProjectMetrics(deps, projectId, range.data));
  });
