import { createMcpTokenSchema } from "@lens/contracts";
import { Hono } from "hono";
import { workspaceAdmin } from "../../middleware/access.js";
import { apiError, jsonInput, requiredSession } from "../../middleware/http.js";
import { appMembership, isUuid } from "../../utils/access.js";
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
    .get("/", workspaceAdmin(deps, loadMembership), async (c) => {
      const app = c.get("workspace");

      return c.json({
        items: await listOrganizationMcpTokens(deps.postgres.db, app.organization.id),
      });
    })
    .post(
      "/",
      workspaceAdmin(deps, loadMembership),
      jsonInput(createMcpTokenSchema, "invalid_token", "Invalid MCP token data"),
      async (c) => {
        const session = requiredSession(c);
        const app = c.get("workspace");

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
    .delete("/:tokenId", workspaceAdmin(deps, loadMembership), async (c) => {
      const app = c.get("workspace");

      const tokenId = c.req.param("tokenId");

      if (!isUuid(tokenId)) {
        return apiError(c, 400, "invalid_token_id", "Token id must be a UUID");
      }

      await deleteOrganizationMcpToken(deps.postgres.db, app.organization.id, tokenId);
      return c.body(null, 204);
    });
};
