import {
  alertDelivery,
  costRecalculation,
  dataDeletionRequest,
  type LensPostgres,
  llmModelPrice,
  project,
} from "@lens/db";
import { and, eq, inArray } from "drizzle-orm";

type PostgresExecutor = Pick<LensPostgres, "select" | "update" | "delete">;

export async function findLlmModelPrices(
  tx: PostgresExecutor,
  organizationId: string,
  modelNames: string[],
) {
  return tx
    .select()
    .from(llmModelPrice)
    .where(
      and(
        eq(llmModelPrice.organizationId, organizationId),
        inArray(llmModelPrice.model, modelNames),
      ),
    );
}

export async function findProjectRetention(db: PostgresExecutor, projectId: string) {
  const [row] = await db
    .select({ retentionDays: project.retentionDays })
    .from(project)
    .where(eq(project.id, projectId))
    .limit(1);
  return row;
}

export async function lockDeletingProject(tx: PostgresExecutor, projectId: string) {
  const [row] = await tx
    .select()
    .from(project)
    .where(and(eq(project.id, projectId), eq(project.state, "deleting")))
    .for("update");
  return row;
}

export async function deleteProjectRow(tx: PostgresExecutor, projectId: string) {
  await tx.delete(project).where(eq(project.id, projectId));
}

export async function findDataDeletionRequest(db: PostgresExecutor, requestId: string) {
  const [request] = await db
    .select()
    .from(dataDeletionRequest)
    .where(eq(dataDeletionRequest.id, requestId))
    .limit(1);
  return request;
}

export async function updateDataDeletionRequestStatus(
  db: PostgresExecutor,
  requestId: string,
  values: {
    status: "queued" | "running" | "completed" | "failed";
    startedAt?: Date;
    completedAt?: Date | null;
    error: string | null;
  },
) {
  await db.update(dataDeletionRequest).set(values).where(eq(dataDeletionRequest.id, requestId));
}

export async function failActiveDataDeletionRequest(
  db: PostgresExecutor,
  requestId: string,
  error: string,
) {
  await db
    .update(dataDeletionRequest)
    .set({ status: "failed", completedAt: new Date(), error })
    .where(
      and(
        eq(dataDeletionRequest.id, requestId),
        inArray(dataDeletionRequest.status, ["queued", "running"]),
      ),
    );
}

export async function findCostRecalculation(db: PostgresExecutor, recalculationId: string) {
  const [run] = await db
    .select()
    .from(costRecalculation)
    .where(eq(costRecalculation.id, recalculationId))
    .limit(1);
  return run;
}

export async function listOrganizationProjectIds(db: PostgresExecutor, organizationId: string) {
  return db
    .select({ id: project.id })
    .from(project)
    .where(eq(project.organizationId, organizationId));
}

export async function updateCostRecalculationStatus(
  db: PostgresExecutor,
  recalculationId: string,
  values: {
    status: "queued" | "running" | "completed" | "failed";
    startedAt?: Date;
    completedAt?: Date | null;
    affectedSpans?: string;
    affectedTraces?: string;
    error: string | null;
  },
) {
  await db.update(costRecalculation).set(values).where(eq(costRecalculation.id, recalculationId));
}

export async function failActiveCostRecalculation(
  db: PostgresExecutor,
  recalculationId: string,
  error: string,
) {
  await db
    .update(costRecalculation)
    .set({ status: "failed", completedAt: new Date(), error })
    .where(
      and(
        eq(costRecalculation.id, recalculationId),
        inArray(costRecalculation.status, ["queued", "running"]),
      ),
    );
}

export async function failPendingAlertDelivery(
  db: PostgresExecutor,
  deliveryId: string,
  attempts: number,
  error: string,
) {
  await db
    .update(alertDelivery)
    .set({ status: "failed", attempts, error })
    .where(and(eq(alertDelivery.id, deliveryId), eq(alertDelivery.status, "pending")));
}
