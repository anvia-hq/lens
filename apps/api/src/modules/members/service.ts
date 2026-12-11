import type { LensPostgres } from "@lens/db";
import { canManage } from "../../utils/access.js";
import {
  deleteOrganizationMember,
  findOrganizationMember,
  listOrganizationInvitations,
  listOrganizationMembers,
  updateOrganizationMemberRole,
} from "./repository.js";

export async function getMembersDirectory(
  db: LensPostgres,
  organizationId: string,
  role: string,
  currentUserId: string,
) {
  const members = await listOrganizationMembers(db, organizationId);
  const invitations = canManage(role) ? await listOrganizationInvitations(db, organizationId) : [];
  return {
    organizationId,
    role,
    canManage: canManage(role),
    members: members.map((row) => ({
      ...row,
      isCurrentUser: row.userId === currentUserId,
      createdAt: row.createdAt.toISOString(),
    })),
    invitations: invitations.map((row) => ({
      ...row,
      expiresAt: row.expiresAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export function getOrganizationMember(db: LensPostgres, memberId: string, organizationId: string) {
  return findOrganizationMember(db, memberId, organizationId);
}

export function changeMemberRole(db: LensPostgres, memberId: string, role: string) {
  return updateOrganizationMemberRole(db, memberId, role);
}

export function removeMember(db: LensPostgres, memberId: string) {
  return deleteOrganizationMember(db, memberId);
}
