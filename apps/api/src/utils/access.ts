import type { LensPostgres, project } from "@lens/db";
import {
  findAppMembership,
  findOrganizationMembership,
  findProjectAccess,
} from "../repository/access.js";

export type ProjectAccess = {
  project: typeof project.$inferSelect;
  role: string;
};

export function canManage(role: string | undefined): boolean {
  return role === "owner" || role === "admin";
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function organizationMembership(
  db: LensPostgres,
  organizationId: string,
  userId: string,
) {
  return findOrganizationMembership(db, organizationId, userId);
}

export async function appMembership(db: LensPostgres, userId: string) {
  return findAppMembership(db, userId);
}

export async function requireProjectAccess(
  db: LensPostgres,
  projectId: string,
  userId: string,
): Promise<ProjectAccess | undefined> {
  if (!isUuid(projectId)) {
    return undefined;
  }

  return findProjectAccess(db, projectId, userId);
}
