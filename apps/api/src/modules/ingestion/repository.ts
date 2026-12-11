import { type LensPostgres, project, projectApiKey } from "@lens/db";
import { and, eq, isNull, lt, or } from "drizzle-orm";

export async function findProjectApiKeyByPublicKey(db: LensPostgres, publicKey: string) {
  const [row] = await db
    .select({
      apiKeyId: projectApiKey.id,
      secretHash: projectApiKey.secretHash,
      revokedAt: projectApiKey.revokedAt,
      project,
    })
    .from(projectApiKey)
    .innerJoin(project, eq(projectApiKey.projectId, project.id))
    .where(eq(projectApiKey.publicKey, publicKey))
    .limit(1);
  return row;
}

export function touchProjectApiKeyLastUsed(
  db: LensPostgres,
  apiKeyId: string,
  now: Date,
  staleBefore: Date,
) {
  return db
    .update(projectApiKey)
    .set({ lastUsedAt: now })
    .where(
      and(
        eq(projectApiKey.id, apiKeyId),
        or(isNull(projectApiKey.lastUsedAt), lt(projectApiKey.lastUsedAt, staleBefore)),
      ),
    );
}
