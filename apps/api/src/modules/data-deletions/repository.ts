import type { DataDeletionInput } from "@lens/contracts";
import { dataDeletionRequest, jobOutbox, jobOutboxValues, type LensPostgres } from "@lens/db";
import { desc, eq } from "drizzle-orm";

export function findProjectDataDeletions(db: LensPostgres, projectId: string) {
  return db
    .select()
    .from(dataDeletionRequest)
    .where(eq(dataDeletionRequest.projectId, projectId))
    .orderBy(desc(dataDeletionRequest.createdAt))
    .limit(100);
}

export function insertDataDeletionWithOutbox(
  db: LensPostgres,
  input: {
    projectId: string;
    entityType: DataDeletionInput["entityType"];
    entityIds: string[];
    requestedBy: string;
  },
) {
  return db.transaction(async (tx) => {
    const [request] = await tx
      .insert(dataDeletionRequest)
      .values({
        projectId: input.projectId,
        entityType: input.entityType,
        entityIds: input.entityIds,
        requestedBy: input.requestedBy,
      })
      .returning();

    if (request === undefined) throw new Error("Deletion request was not created");

    await tx.insert(jobOutbox).values(
      jobOutboxValues({
        queue: "maintenance",
        name: "delete-data",
        payload: { requestId: request.id },
      }),
    );
    return request;
  });
}
