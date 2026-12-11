import type { DataDeletionInput } from "@lens/contracts";
import { dataDeletionRequestFromRow, type LensPostgres } from "@lens/db";
import { findProjectDataDeletions, insertDataDeletionWithOutbox } from "./repository.js";

export async function listProjectDataDeletions(db: LensPostgres, projectId: string) {
  const rows = await findProjectDataDeletions(db, projectId);
  return rows.map(dataDeletionRequestFromRow);
}

export async function createProjectDataDeletion(
  db: LensPostgres,
  projectId: string,
  requestedBy: string,
  input: DataDeletionInput,
) {
  const created = await insertDataDeletionWithOutbox(db, {
    projectId,
    entityType: input.entityType,
    entityIds: input.ids,
    requestedBy,
  });
  return dataDeletionRequestFromRow(created);
}
