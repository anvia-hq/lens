import { and, eq } from "drizzle-orm";
import type { LensPostgres } from "./index.js";
import { project } from "./schema.js";

export async function withActiveProjectWrite<T>(
  db: LensPostgres,
  projectId: string,
  write: (row: typeof project.$inferSelect, tx: LensPostgres) => Promise<T>,
): Promise<T | undefined> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(project)
      .where(and(eq(project.id, projectId), eq(project.state, "active")))
      .for("share");

    if (row === undefined) return undefined;

    return write(row, tx);
  });
}
