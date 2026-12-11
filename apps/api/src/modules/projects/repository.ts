import { jobOutbox, jobOutboxValues, type LensPostgres, project, projectApiKey } from "@lens/db";
import { and, eq } from "drizzle-orm";

export function findOrganizationProjects(db: LensPostgres, organizationId: string) {
  return db.select().from(project).where(eq(project.organizationId, organizationId));
}

export async function insertProject(
  db: LensPostgres,
  values: { organizationId: string; name: string; slug: string },
) {
  const [created] = await db.insert(project).values(values).returning();
  return created;
}

export function updateActiveProjectRetention(
  db: LensPostgres,
  projectId: string,
  retentionDays: string,
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(project)
      .set({
        retentionDays,
        updatedAt: new Date(),
      })
      .where(and(eq(project.id, projectId), eq(project.state, "active")))
      .returning();

    if (row === undefined) return null;

    await tx.insert(jobOutbox).values(
      jobOutboxValues({
        queue: "maintenance",
        name: "reconcile-retention",
        payload: { projectId },
      }),
    );
    return row;
  });
}

export function markProjectDeleting(db: LensPostgres, projectId: string) {
  return db.transaction(async (tx) => {
    const [deleting] = await tx
      .update(project)
      .set({ state: "deleting", updatedAt: new Date() })
      .where(and(eq(project.id, projectId), eq(project.state, "active")))
      .returning({ id: project.id });

    if (deleting === undefined) return;

    await tx
      .update(projectApiKey)
      .set({ revokedAt: new Date() })
      .where(eq(projectApiKey.projectId, projectId));
    await tx.insert(jobOutbox).values(
      jobOutboxValues({
        queue: "maintenance",
        name: "delete-project",
        payload: { projectId },
      }),
    );
  });
}
