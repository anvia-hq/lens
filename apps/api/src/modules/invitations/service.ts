import type { LensPostgres } from "@lens/db";
import { findInvitationById } from "./repository.js";
import { invitationResponse } from "./schema.js";

export async function getInvitationSummary(db: LensPostgres, invitationId: string) {
  const row = await findInvitationById(db, invitationId);

  if (row === undefined) return undefined;

  return invitationResponse(row);
}
