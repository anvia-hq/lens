import { Hono } from "hono";
import { appMembership } from "../../utils/access.js";
import { workspaceAdmin } from "../../middleware/access.js";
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
  return new Hono<AppEnv>().get("/health", workspaceAdmin(deps, loadMembership), async (c) => {
    c.header("Cache-Control", "no-store");
    return c.json(await loadHealth(deps));
  });
};
