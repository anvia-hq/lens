import { Hono } from "hono";
import { appMembership, canManage } from "../../utils/access.js";
import { apiError, requiredSession } from "../../middleware/http.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { collectSystemHealth } from "./health.js";

export type SystemHealthRouterOverrides = {
  appMembership?: typeof appMembership;
  collectSystemHealth?: typeof collectSystemHealth;
};

export const createSystemHealthRouter = (
  deps: ApiDependencies,
  overrides?: SystemHealthRouterOverrides,
) => {
  const loadMembership = overrides?.appMembership ?? appMembership;
  const loadHealth = overrides?.collectSystemHealth ?? collectSystemHealth;
  return new Hono<AppEnv>().get("/health", async (c) => {
    const membership = await loadMembership(deps.postgres.db, requiredSession(c).user.id);

    if (membership === undefined) {
      return apiError(c, 403, "forbidden", "Membership is required");
    }

    if (!canManage(membership.membership.role)) {
      return apiError(c, 403, "forbidden", "Admin access is required");
    }

    c.header("Cache-Control", "no-store");
    return c.json(await loadHealth(deps));
  });
};
