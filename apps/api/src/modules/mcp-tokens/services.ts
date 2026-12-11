import type { McpToken } from "@lens/contracts";
import type { LensPostgres, mcpToken } from "@lens/db";
import { createMcpCredentials } from "../../utils/security.js";
import { findOrganizationMcpTokens, insertMcpToken, revokeMcpToken } from "./repository.js";

export function mcpTokenFromRow(row: typeof mcpToken.$inferSelect): McpToken {
  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    tokenPrefix: row.tokenPrefix,
    allowRawPayloads: row.allowRawPayloads,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  };
}

export async function listOrganizationMcpTokens(db: LensPostgres, organizationId: string) {
  const rows = await findOrganizationMcpTokens(db, organizationId);
  return rows.map(mcpTokenFromRow);
}

export async function createOrganizationMcpToken(
  db: LensPostgres,
  pepper: string,
  input: {
    organizationId: string;
    name: string;
    allowRawPayloads: boolean;
    createdBy: string;
    expiresAt: Date | null;
  },
) {
  const generated = createMcpCredentials(pepper);
  const created = await insertMcpToken(db, {
    organizationId: input.organizationId,
    name: input.name,
    tokenPrefix: generated.prefix,
    tokenHash: generated.hash,
    allowRawPayloads: input.allowRawPayloads,
    createdBy: input.createdBy,
    expiresAt: input.expiresAt,
  });

  if (created === undefined) return undefined;

  return { ...mcpTokenFromRow(created), token: generated.token };
}

export function deleteOrganizationMcpToken(
  db: LensPostgres,
  organizationId: string,
  tokenId: string,
) {
  return revokeMcpToken(db, organizationId, tokenId);
}
