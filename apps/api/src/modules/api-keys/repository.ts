import { type LensPostgres, projectApiKey } from "@lens/db";
import { and, eq } from "drizzle-orm";

export function findProjectApiKeys(db: LensPostgres, projectId: string) {
  return db.select().from(projectApiKey).where(eq(projectApiKey.projectId, projectId));
}

export async function insertProjectApiKey(
  db: LensPostgres,
  values: {
    projectId: string;
    name: string;
    publicKey: string;
    secretHash: string;
    createdBy: string;
  },
) {
  const [created] = await db.insert(projectApiKey).values(values).returning();
  return created;
}

export async function revokeProjectApiKey(db: LensPostgres, projectId: string, keyId: string) {
  await db
    .update(projectApiKey)
    .set({ revokedAt: new Date() })
    .where(and(eq(projectApiKey.id, keyId), eq(projectApiKey.projectId, projectId)));
}
