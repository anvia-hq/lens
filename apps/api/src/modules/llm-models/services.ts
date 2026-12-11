import type { ClickHouseClient } from "@clickhouse/client";
import type {
  CostRecalculation,
  CostRecalculationsResponse,
  LlmModel,
  LlmModelsResponse,
} from "@lens/contracts";
import { type LensPostgres, listObservedModels } from "@lens/db";
import {
  deleteModelPriceRow,
  findActiveRecalculations,
  findOrganizationModelPrices,
  findOrganizationProjectIds,
  findRecentOrganizationRecalculations,
  insertCostRecalculationWithOutbox,
  insertModelPrice,
  updateModelPriceRow,
} from "./repository.js";

export async function listOrganizationModels(
  db: LensPostgres,
  clickhouse: ClickHouseClient,
  organizationId: string,
): Promise<LlmModelsResponse> {
  const [prices, projectRows] = await Promise.all([
    findOrganizationModelPrices(db, organizationId),
    findOrganizationProjectIds(db, organizationId),
  ]);
  const observed = new Set(
    await listObservedModels(
      clickhouse,
      projectRows.map((row) => row.id),
    ),
  );
  const configured = new Map(prices.map((row) => [row.model, row]));
  const names = Array.from(new Set([...observed, ...configured.keys()])).sort((left, right) =>
    left.localeCompare(right),
  );
  const items: LlmModel[] = names.map((model) => {
    const row = configured.get(model);
    return {
      id: row?.id ?? null,
      model,
      observed: observed.has(model),
      inputPricePerMillion: row === undefined ? null : Number(row.inputPricePerMillion),
      cachedInputPricePerMillion:
        row?.cachedInputPricePerMillion === null || row === undefined
          ? null
          : Number(row.cachedInputPricePerMillion),
      outputPricePerMillion: row === undefined ? null : Number(row.outputPricePerMillion),
      updatedAt: row?.updatedAt.toISOString() ?? null,
    };
  });
  return { items };
}

export async function listOrganizationRecalculations(
  db: LensPostgres,
  organizationId: string,
): Promise<CostRecalculationsResponse> {
  const rows = await findRecentOrganizationRecalculations(db, organizationId);
  const recalculations = rows.map(({ recalculation, requester }): CostRecalculation => ({
    id: recalculation.id,
    status: recalculation.status,
    from: recalculation.from?.toISOString() ?? null,
    to: recalculation.to?.toISOString() ?? null,
    requestedBy: { id: requester.id, name: requester.name, email: requester.email },
    affectedSpans:
      recalculation.affectedSpans === null ? null : Number(recalculation.affectedSpans),
    affectedTraces:
      recalculation.affectedTraces === null ? null : Number(recalculation.affectedTraces),
    error: recalculation.error,
    createdAt: recalculation.createdAt.toISOString(),
    startedAt: recalculation.startedAt?.toISOString() ?? null,
    completedAt: recalculation.completedAt?.toISOString() ?? null,
  }));
  return {
    recalculations,
    hasActiveRecalculation: recalculations.some(
      (run) => run.status === "queued" || run.status === "running",
    ),
  };
}

export async function startOrganizationRecalculation(
  db: LensPostgres,
  organizationId: string,
  requestedBy: string,
  range: { from?: string; to?: string },
): Promise<
  | { status: "active" }
  | { status: "no_prices" }
  | { status: "create_failed" }
  | { status: "created"; id: string; recalculationStatus: string }
> {
  const active = await findActiveRecalculations(db, organizationId);

  if (active.length > 0) return { status: "active" };

  const prices = await findOrganizationModelPrices(db, organizationId);

  if (prices.length === 0) return { status: "no_prices" };

  let created: Awaited<ReturnType<typeof insertCostRecalculationWithOutbox>>;
  try {
    created = await insertCostRecalculationWithOutbox(db, {
      organizationId,
      requestedBy,
      from: range.from === undefined ? null : new Date(range.from),
      to: range.to === undefined ? null : new Date(range.to),
      priceSnapshot: prices.map((price) => ({
        model: price.model,
        inputPricePerMillion: Number(price.inputPricePerMillion),
        cachedInputPricePerMillion:
          price.cachedInputPricePerMillion === null
            ? null
            : Number(price.cachedInputPricePerMillion),
        outputPricePerMillion: Number(price.outputPricePerMillion),
      })),
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { status: "active" };

    throw error;
  }

  if (created === undefined) return { status: "create_failed" };

  return { status: "created", id: created.id, recalculationStatus: created.status };
}

export function createOrganizationModelPrice(
  db: LensPostgres,
  organizationId: string,
  input: {
    model: string;
    inputPricePerMillion: number;
    cachedInputPricePerMillion?: number | null;
    outputPricePerMillion: number;
  },
) {
  return insertModelPrice(db, {
    organizationId,
    model: input.model,
    ...priceValues(input),
  });
}

export function updateOrganizationModelPrice(
  db: LensPostgres,
  organizationId: string,
  modelId: string,
  input: {
    inputPricePerMillion: number;
    cachedInputPricePerMillion?: number | null;
    outputPricePerMillion: number;
  },
) {
  return updateModelPriceRow(db, organizationId, modelId, priceValues(input));
}

export function deleteOrganizationModelPrice(
  db: LensPostgres,
  organizationId: string,
  modelId: string,
) {
  return deleteModelPriceRow(db, organizationId, modelId);
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23505"
  );
}

function priceValues(input: {
  inputPricePerMillion: number;
  cachedInputPricePerMillion?: number | null;
  outputPricePerMillion: number;
}) {
  return {
    inputPricePerMillion: String(input.inputPricePerMillion),
    cachedInputPricePerMillion:
      input.cachedInputPricePerMillion === null || input.cachedInputPricePerMillion === undefined
        ? null
        : String(input.cachedInputPricePerMillion),
    outputPricePerMillion: String(input.outputPricePerMillion),
  };
}
