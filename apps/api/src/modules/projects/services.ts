import type { Project } from "@lens/contracts";
import type { LensPostgres, project } from "@lens/db";
import { parseRetentionDays } from "../../utils/project.js";
import {
  findOrganizationProjects,
  insertProject,
  markProjectDeleting,
  updateActiveProjectRetention,
} from "./repository.js";

export function projectFromRow(row: typeof project.$inferSelect): Project {
  return {
    id: row.id,
    teamId: row.organizationId,
    name: row.name,
    slug: row.slug,
    state: row.state,
    settings: {
      retentionDays: parseRetentionDays(row.retentionDays),
    },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listProjectsForOrganization(
  db: LensPostgres,
  organizationId: string,
  role: string,
) {
  const rows = await findOrganizationProjects(db, organizationId);
  return rows.map((row) => ({ ...projectFromRow(row), role }));
}

export async function createProjectForOrganization(
  db: LensPostgres,
  values: { organizationId: string; name: string; slug: string },
) {
  const created = await insertProject(db, values);
  return created === undefined ? undefined : projectFromRow(created);
}

export async function updateProjectRetention(
  db: LensPostgres,
  projectId: string,
  retentionDays: number | null,
) {
  const updated = await updateActiveProjectRetention(
    db,
    projectId,
    retentionDays === null ? "unlimited" : String(retentionDays),
  );
  return updated === null ? null : projectFromRow(updated);
}

export function startProjectDeletion(db: LensPostgres, projectId: string) {
  return markProjectDeleting(db, projectId);
}
