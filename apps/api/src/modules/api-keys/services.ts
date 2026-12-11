import type { ProjectApiKey } from "@lens/contracts";
import type { LensPostgres, projectApiKey } from "@lens/db";
import { createIngestionCredentials } from "../../utils/security.js";
import { findProjectApiKeys, insertProjectApiKey, revokeProjectApiKey } from "./repository.js";

export function apiKeyFromRow(row: typeof projectApiKey.$inferSelect): ProjectApiKey {
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    publicKey: row.publicKey,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  };
}

export async function listProjectApiKeys(db: LensPostgres, projectId: string) {
  const rows = await findProjectApiKeys(db, projectId);
  return rows.map(apiKeyFromRow);
}

export async function createProjectApiKey(
  db: LensPostgres,
  pepper: string,
  input: { projectId: string; name: string; createdBy: string },
) {
  const generated = createIngestionCredentials(pepper);
  const created = await insertProjectApiKey(db, {
    projectId: input.projectId,
    name: input.name,
    publicKey: generated.publicKey,
    secretHash: generated.hash,
    createdBy: input.createdBy,
  });

  if (created === undefined) return undefined;

  return { ...apiKeyFromRow(created), secretKey: generated.secretKey };
}

export function deleteProjectApiKey(db: LensPostgres, projectId: string, keyId: string) {
  return revokeProjectApiKey(db, projectId, keyId);
}
