import { createMcpTokenSchema } from "@lens/contracts";
import { Hono } from "hono";
import { apiError, jsonInput, requiredSession } from "../../middleware/http.js";
import { appMembership, canManage, isUuid } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import {
  createOrganizationMcpToken,
  deleteOrganizationMcpToken,
  listOrganizationMcpTokens,
} from "./services.js";

export type McpTokensRouterOverrides = {
  appMembership?: typeof appMembership;
};

export const createMcpTokensRouter = (
  deps: ApiDependencies,
  overrides?: McpTokensRouterOverrides,
) => {
  const loadMembership = overrides?.appMembership ?? appMembership;
  return new Hono<AppEnv>()
    .get("/", async (c) => {
      const app = await loadMembership(deps.postgres.db, requiredSession(c).user.id);

      if (app === undefined) return forbidden(c);

      if (!canManage(app.membership.role)) return adminRequired(c);

      return c.json({
        items: await listOrganizationMcpTokens(deps.postgres.db, app.organization.id),
      });
    })
    .post(
      "/",
      jsonInput(createMcpTokenSchema, "invalid_token", "Invalid MCP token data"),
      async (c) => {
        const session = requiredSession(c);
        const app = await loadMembership(deps.postgres.db, session.user.id);

        if (app === undefined) return forbidden(c);

        if (!canManage(app.membership.role)) return adminRequired(c);

        const parsed = c.req.valid("json");
        const expiresAt = parsed.expiresAt === null ? null : new Date(parsed.expiresAt);

        if (expiresAt !== null && expiresAt.getTime() <= Date.now()) {
          return apiError(c, 400, "invalid_expiry", "Token expiry must be in the future");
        }

        const created = await createOrganizationMcpToken(
          deps.postgres.db,
          deps.config.INGESTION_KEY_PEPPER,
          {
            organizationId: app.organization.id,
            name: parsed.name,
            allowRawPayloads: parsed.allowRawPayloads,
            createdBy: session.user.id,
            expiresAt,
          },
        );

        if (created === undefined) {
          return apiError(c, 500, "create_failed", "MCP token was not created");
        }

        return c.json(created, 201);
      },
    )
    .delete("/:tokenId", async (c) => {
      const app = await loadMembership(deps.postgres.db, requiredSession(c).user.id);

      if (app === undefined) return forbidden(c);

      if (!canManage(app.membership.role)) return adminRequired(c);

      const tokenId = c.req.param("tokenId");

      if (!isUuid(tokenId)) {
        return apiError(c, 400, "invalid_token_id", "Token id must be a UUID");
      }

      await deleteOrganizationMcpToken(deps.postgres.db, app.organization.id, tokenId);
      return c.body(null, 204);
    });
};

function forbidden(c: Parameters<typeof requiredSession>[0]) {
  return apiError(c, 403, "forbidden", "Membership is required");
}

function adminRequired(c: Parameters<typeof requiredSession>[0]) {
  return apiError(c, 403, "forbidden", "Admin access is required");
}
