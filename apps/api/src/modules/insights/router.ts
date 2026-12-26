import { metricsRangeSchema } from "@lens/contracts";
import { Hono } from "hono";
import { projectMember } from "../../middleware/access.js";
import { apiError } from "../../middleware/http.js";
import { requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { fetchProjectInsights } from "./service.js";

export type InsightsRouterOverrides = {
  requireProjectAccess?: typeof requireProjectAccess;
  fetchProjectInsights?: typeof fetchProjectInsights;
};

export const createInsightsRouter = (
  deps: ApiDependencies,
  overrides?: InsightsRouterOverrides,
) => {
  const checkAccess = overrides?.requireProjectAccess ?? requireProjectAccess;
  const loadInsights = overrides?.fetchProjectInsights ?? fetchProjectInsights;

  return new Hono<AppEnv>().get(
    "/:projectId/insights",
    projectMember(deps, checkAccess),
    async (c) => {
      const projectId = c.req.param("projectId");
      const range = metricsRangeSchema.safeParse(c.req.query("range") ?? "24h");

      if (!range.success) {
        return apiError(c, 400, "invalid_range", "Range must be one of 24h, 7d, or 30d");
      }

      return c.json(await loadInsights(deps, projectId, range.data, c.req.raw.signal));
    },
  );
};
