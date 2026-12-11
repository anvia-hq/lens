import type { MiddlewareHandler } from "hono";
import type { ApiDependencies, AppEnv } from "../utils/types.js";
import { apiError } from "./http.js";

export function createSessionMiddleware(deps: ApiDependencies): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const session = await deps.auth.api.getSession({ headers: c.req.raw.headers });

    if (session === null) return apiError(c, 401, "unauthorized", "Sign in is required");

    c.set("session", session);
    await next();
  };
}
