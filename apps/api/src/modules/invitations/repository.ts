import { invitation, type LensPostgres } from "@lens/db";
import { eq } from "drizzle-orm";

export async function findInvitationById(db: LensPostgres, invitationId: string) {
  const [row] = await db
    .select({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
    })
    .from(invitation)
    .where(eq(invitation.id, invitationId))
    .limit(1);
  return row;
}
