import { type LensPostgres, mcpToken } from "@lens/db";
import { and, desc, eq } from "drizzle-orm";

export function findOrganizationMcpTokens(db: LensPostgres, organizationId: string) {
  return db
    .select()
    .from(mcpToken)
    .where(eq(mcpToken.organizationId, organizationId))
    .orderBy(desc(mcpToken.createdAt));
}

export async function insertMcpToken(
  db: LensPostgres,
  values: {
    organizationId: string;
    name: string;
    tokenPrefix: string;
    tokenHash: string;
    allowRawPayloads: boolean;
    createdBy: string;
    expiresAt: Date | null;
  },
) {
  const [created] = await db.insert(mcpToken).values(values).returning();
  return created;
}

export async function revokeMcpToken(db: LensPostgres, organizationId: string, tokenId: string) {
  await db
    .update(mcpToken)
    .set({ revokedAt: new Date() })
    .where(and(eq(mcpToken.id, tokenId), eq(mcpToken.organizationId, organizationId)));
}
