import { type LensPostgres, mcpToken, project } from "@lens/db";
import { and, eq, isNull, lt, or } from "drizzle-orm";

export async function findMcpTokenByHash(db: LensPostgres, tokenHash: string) {
  const [row] = await db.select().from(mcpToken).where(eq(mcpToken.tokenHash, tokenHash)).limit(1);
  return row;
}

export function touchMcpTokenLastUsed(
  db: LensPostgres,
  tokenId: string,
  now: Date,
  staleBefore: Date,
) {
  return db
    .update(mcpToken)
    .set({ lastUsedAt: now })
    .where(
      and(
        eq(mcpToken.id, tokenId),
        or(isNull(mcpToken.lastUsedAt), lt(mcpToken.lastUsedAt, staleBefore)),
      ),
    );
}

export function listActiveOrganizationProjects(db: LensPostgres, organizationId: string) {
  return db
    .select({ id: project.id, name: project.name, slug: project.slug })
    .from(project)
    .where(and(eq(project.organizationId, organizationId), eq(project.state, "active")))
    .orderBy(project.name);
}

export async function findOrganizationProject(
  db: LensPostgres,
  projectId: string,
  organizationId: string,
) {
  const [row] = await db
    .select({ id: project.id, name: project.name, slug: project.slug, state: project.state })
    .from(project)
    .where(and(eq(project.id, projectId), eq(project.organizationId, organizationId)))
    .limit(1);
  return row;
}
