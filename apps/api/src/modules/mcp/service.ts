import type { AuthInfo } from "@modelcontextprotocol/server";
import { hashMcpToken } from "../../utils/security.js";
import type { ApiDependencies } from "../../utils/types.js";
import { findMcpTokenByHash, touchMcpTokenLastUsed } from "./repository.js";
import type { McpPrincipal } from "./tools.js";

export async function authenticateMcpToken(deps: ApiDependencies, token: string) {
  const tokenHash = hashMcpToken(token, deps.config.INGESTION_KEY_PEPPER);
  const row = await findMcpTokenByHash(deps.postgres.db, tokenHash);

  if (
    row === undefined ||
    row.revokedAt !== null ||
    (row.expiresAt !== null && row.expiresAt.getTime() <= Date.now())
  ) {
    return undefined;
  }

  const principal: McpPrincipal = {
    tokenId: row.id,
    organizationId: row.organizationId,
    allowRawPayloads: row.allowRawPayloads,
  };
  const endpoint = new URL("/api/mcp", deps.config.PUBLIC_APP_URL);
  const authInfo: AuthInfo = {
    token,
    clientId: row.id,
    scopes: row.allowRawPayloads ? ["observability:read", "payloads:read"] : ["observability:read"],
    expiresAt: row.expiresAt ? Math.floor(row.expiresAt.getTime() / 1_000) : undefined,
    resource: endpoint,
    extra: { principal },
  };
  return { authInfo, principal };
}

export function recordMcpTokenUsage(deps: ApiDependencies, principal: McpPrincipal): void {
  const now = new Date();
  const staleBefore = new Date(now.getTime() - 5 * 60_000);
  void touchMcpTokenLastUsed(deps.postgres.db, principal.tokenId, now, staleBefore).catch(
    (error: unknown) =>
      deps.logger.warn(
        { err: error, tokenId: principal.tokenId },
        "failed to record MCP token usage",
      ),
  );
}
