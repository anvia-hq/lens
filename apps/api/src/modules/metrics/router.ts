import { metricsRangeSchema } from "@lens/contracts";
import { Hono } from "hono";
import { apiError, requiredSession } from "../../middleware/http.js";
import { requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { fetchProjectMetrics } from "./service.js";

export const createMetricsRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>().get("/:projectId/metrics", async (c) => {
    const projectId = c.req.param("projectId");
    const access = await requireProjectAccess(
      deps.postgres.db,
      projectId,
      requiredSession(c).user.id,
    );

    if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

    const range = metricsRangeSchema.safeParse(c.req.query("range") ?? "24h");

    if (!range.success) {
      return apiError(c, 400, "invalid_range", "Range must be one of 24h, 7d, or 30d");
    }

    return c.json(await fetchProjectMetrics(deps, projectId, range.data));
  });
