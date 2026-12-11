import { Hono } from "hono";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { authRouteMethods } from "./schema.js";
import { isWorkspaceInitialized } from "./services.js";

export const createAuthRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>().on(authRouteMethods, "/*", (c) => deps.auth.handler(c.req.raw));

export const createSetupRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>().get("/", async (c) => {
    const initialized = await isWorkspaceInitialized(deps.postgres.db);
    return c.json({
      initialized,
      passwordLoginEnabled: deps.config.PASSWORD_LOGIN_ENABLED,
      oidc: deps.config.OIDC_ENABLED
        ? {
            providerId: deps.config.OIDC_PROVIDER_ID,
            displayName: deps.config.OIDC_DISPLAY_NAME,
          }
        : null,
    });
  });
