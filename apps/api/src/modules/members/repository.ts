import { invitation, type LensPostgres, member, user } from "@lens/db";
import { and, eq } from "drizzle-orm";

export function listOrganizationMembers(db: LensPostgres, organizationId: string) {
  return db
    .select({
      id: member.id,
      userId: member.userId,
      name: user.name,
      email: user.email,
      image: user.image,
      role: member.role,
      createdAt: member.createdAt,
    })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(eq(member.organizationId, organizationId));
}

export function listOrganizationInvitations(db: LensPostgres, organizationId: string) {
  return db
    .select({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
    })
    .from(invitation)
    .where(eq(invitation.organizationId, organizationId));
}

export async function findOrganizationMember(
  db: LensPostgres,
  memberId: string,
  organizationId: string,
) {
  const [target] = await db
    .select()
    .from(member)
    .where(and(eq(member.id, memberId), eq(member.organizationId, organizationId)))
    .limit(1);
  return target;
}

export async function updateOrganizationMemberRole(
  db: LensPostgres,
  memberId: string,
  role: string,
) {
  const [updated] = await db
    .update(member)
    .set({ role })
    .where(eq(member.id, memberId))
    .returning();
  return updated;
}

export async function deleteOrganizationMember(db: LensPostgres, memberId: string) {
  await db.delete(member).where(eq(member.id, memberId));
}
