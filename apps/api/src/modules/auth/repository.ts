import { randomUUID } from "node:crypto";
import {
  account,
  invitation,
  type LensPostgres,
  member,
  organization,
  user as userTable,
} from "@lens/db";
import { and, asc, eq, gt } from "drizzle-orm";

export async function findAnyUser(db: LensPostgres) {
  const [existing] = await db.select({ id: userTable.id }).from(userTable).limit(1);
  return existing;
}

export async function findUserByEmail(db: LensPostgres, email: string) {
  const [existing] = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(eq(userTable.email, email))
    .limit(1);
  return existing;
}

export async function findUserMembership(db: LensPostgres, userId: string) {
  const [existingMembership] = await db
    .select({ id: member.id })
    .from(member)
    .where(eq(member.userId, userId))
    .limit(1);
  return existingMembership;
}

export async function findOidcAccount(db: LensPostgres, userId: string, providerId: string) {
  const [oidcAccount] = await db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, providerId)))
    .limit(1);
  return oidcAccount;
}

export async function findPendingInvitationByEmail(db: LensPostgres, email: string) {
  const [pendingInvitation] = await db
    .select({
      id: invitation.id,
      organizationId: invitation.organizationId,
      role: invitation.role,
    })
    .from(invitation)
    .where(
      and(
        eq(invitation.email, email),
        eq(invitation.status, "pending"),
        gt(invitation.expiresAt, new Date()),
      ),
    )
    .orderBy(asc(invitation.createdAt))
    .limit(1);
  return pendingInvitation;
}

export async function findFirstOrganization(db: LensPostgres) {
  const [workspace] = await db
    .select({ id: organization.id })
    .from(organization)
    .orderBy(asc(organization.createdAt))
    .limit(1);
  return workspace;
}

export async function findOldestUserMembership(db: LensPostgres, userId: string) {
  const [existingMembership] = await db
    .select({ organizationId: member.organizationId })
    .from(member)
    .where(eq(member.userId, userId))
    .orderBy(asc(member.createdAt))
    .limit(1);
  return existingMembership;
}

export async function findUserEmailAndVerification(db: LensPostgres, userId: string) {
  const [existing] = await db
    .select({ email: userTable.email, emailVerified: userTable.emailVerified })
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  return existing;
}

export function provisionOidcMembership(
  db: LensPostgres,
  input: {
    userId: string;
    organizationId: string;
    role: "admin" | "member";
    invitationId?: string;
  },
): Promise<string | undefined> {
  return db.transaction(async (tx) => {
    await tx
      .insert(member)
      .values({
        id: randomUUID(),
        organizationId: input.organizationId,
        userId: input.userId,
        role: input.role,
        createdAt: new Date(),
      })
      .onConflictDoNothing();

    const [provisionedMembership] = await tx
      .select({ organizationId: member.organizationId })
      .from(member)
      .where(eq(member.userId, input.userId))
      .orderBy(asc(member.createdAt))
      .limit(1);

    if (provisionedMembership === undefined) return undefined;

    if (
      input.invitationId !== undefined &&
      provisionedMembership.organizationId === input.organizationId
    ) {
      await tx
        .update(invitation)
        .set({ status: "accepted" })
        .where(and(eq(invitation.id, input.invitationId), eq(invitation.status, "pending")));
    }

    return provisionedMembership.organizationId;
  });
}
