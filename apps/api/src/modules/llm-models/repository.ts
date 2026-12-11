import {
  costRecalculation,
  jobOutbox,
  jobOutboxValues,
  type LensPostgres,
  llmModelPrice,
  project,
  user,
} from "@lens/db";
import { and, desc, eq, inArray } from "drizzle-orm";

export function findOrganizationModelPrices(db: LensPostgres, organizationId: string) {
  return db.select().from(llmModelPrice).where(eq(llmModelPrice.organizationId, organizationId));
}

export function findOrganizationProjectIds(db: LensPostgres, organizationId: string) {
  return db
    .select({ id: project.id })
    .from(project)
    .where(eq(project.organizationId, organizationId));
}

export function findRecentOrganizationRecalculations(db: LensPostgres, organizationId: string) {
  return db
    .select({ recalculation: costRecalculation, requester: user })
    .from(costRecalculation)
    .innerJoin(user, eq(costRecalculation.requestedBy, user.id))
    .where(eq(costRecalculation.organizationId, organizationId))
    .orderBy(desc(costRecalculation.createdAt))
    .limit(10);
}

export function findActiveRecalculations(db: LensPostgres, organizationId: string) {
  return db
    .select({ id: costRecalculation.id })
    .from(costRecalculation)
    .where(
      and(
        eq(costRecalculation.organizationId, organizationId),
        inArray(costRecalculation.status, ["queued", "running"]),
      ),
    )
    .limit(1);
}

export function insertCostRecalculationWithOutbox(
  db: LensPostgres,
  input: {
    organizationId: string;
    requestedBy: string;
    from: Date | null;
    to: Date | null;
    priceSnapshot: Array<{
      model: string;
      inputPricePerMillion: number;
      cachedInputPricePerMillion: number | null;
      outputPricePerMillion: number;
    }>;
  },
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(costRecalculation)
      .values({
        organizationId: input.organizationId,
        requestedBy: input.requestedBy,
        from: input.from,
        to: input.to,
        priceSnapshot: input.priceSnapshot,
      })
      .returning();

    if (row === undefined) return undefined;

    await tx.insert(jobOutbox).values(
      jobOutboxValues({
        queue: "costs",
        name: "recalculate-model-costs",
        payload: { recalculationId: row.id },
      }),
    );
    return row;
  });
}

export async function insertModelPrice(
  db: LensPostgres,
  values: {
    organizationId: string;
    model: string;
    inputPricePerMillion: string;
    cachedInputPricePerMillion: string | null;
    outputPricePerMillion: string;
  },
) {
  const [created] = await db.insert(llmModelPrice).values(values).returning();
  return created;
}

export async function updateModelPriceRow(
  db: LensPostgres,
  organizationId: string,
  modelId: string,
  values: {
    inputPricePerMillion: string;
    cachedInputPricePerMillion: string | null;
    outputPricePerMillion: string;
  },
) {
  const [updated] = await db
    .update(llmModelPrice)
    .set({ ...values, updatedAt: new Date() })
    .where(and(eq(llmModelPrice.id, modelId), eq(llmModelPrice.organizationId, organizationId)))
    .returning();
  return updated;
}

export async function deleteModelPriceRow(
  db: LensPostgres,
  organizationId: string,
  modelId: string,
) {
  const [deleted] = await db
    .delete(llmModelPrice)
    .where(and(eq(llmModelPrice.id, modelId), eq(llmModelPrice.organizationId, organizationId)))
    .returning({ id: llmModelPrice.id });
  return deleted;
}
