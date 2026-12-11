import {
  deleteDataJobSchema,
  deleteProjectTelemetryJobSchema,
  dispatchAlertJobSchema,
  type IngestEvaluationsJob,
  type IngestTraceJob,
  ingestEvaluationsJobSchema,
  ingestTraceJobSchema,
  type MaterializeTraceJob,
  materializeTraceJobSchema,
  recalculateModelCostsJobSchema,
  reconcileRetentionJobSchema,
} from "@lens/contracts";
import {
  applyModelPrices,
  type ClickHouseClient,
  deleteProjectTelemetry,
  deleteTelemetryEntities,
  insertEvaluationRuns,
  insertEvaluations,
  insertSpans,
  materializeTrace,
  type PostgresConnection,
  recalculateModelCosts,
  reconcileProjectRetention,
  withActiveProjectWrite,
} from "@lens/db";
import { type LensQueues, materializeJobId } from "@lens/queue";
import type { Job } from "bullmq";
import type { Logger } from "pino";
import {
  deleteProjectRow,
  failActiveCostRecalculation,
  failActiveDataDeletionRequest,
  failPendingAlertDelivery,
  findCostRecalculation,
  findDataDeletionRequest,
  findLlmModelPrices,
  findProjectRetention,
  listOrganizationProjectIds,
  lockDeletingProject,
  updateCostRecalculationStatus,
  updateDataDeletionRequestStatus,
} from "./repository.js";

export type ProcessorStore = {
  applyModelPrices: typeof applyModelPrices;
  deleteProjectTelemetry: typeof deleteProjectTelemetry;
  deleteTelemetryEntities: typeof deleteTelemetryEntities;
  insertEvaluationRuns: typeof insertEvaluationRuns;
  insertEvaluations: typeof insertEvaluations;
  insertSpans: typeof insertSpans;
  materializeTrace: typeof materializeTrace;
  recalculateModelCosts: typeof recalculateModelCosts;
  reconcileProjectRetention: typeof reconcileProjectRetention;
  withActiveProjectWrite: typeof withActiveProjectWrite;
};

const defaultProcessorStore: ProcessorStore = {
  applyModelPrices,
  deleteProjectTelemetry,
  deleteTelemetryEntities,
  insertEvaluationRuns,
  insertEvaluations,
  insertSpans,
  materializeTrace,
  recalculateModelCosts,
  reconcileProjectRetention,
  withActiveProjectWrite,
};

export type ProcessorDependencies = {
  clickhouse: ClickHouseClient;
  postgres: PostgresConnection;
  queues: LensQueues;
  logger: Logger;
  materializeDelayMs: number;
  appUrl: string;
  store?: Partial<ProcessorStore>;
};

export function createIngestTraceProcessor(deps: ProcessorDependencies) {
  const store = { ...defaultProcessorStore, ...deps.store };
  return async (job: Job<IngestTraceJob>) => {
    const data = ingestTraceJobSchema.parse(job.data);
    const traceIds = await store.withActiveProjectWrite(
      deps.postgres.db,
      data.projectId,
      async (projectRow, tx) => {
        const modelNames = Array.from(
          new Set(
            data.spans.flatMap((span) =>
              span.model === null ||
              (span.observationKind !== "generation" && span.observationKind !== "embedding")
                ? []
                : [span.model],
            ),
          ),
        );
        const priceRows =
          modelNames.length === 0
            ? []
            : await findLlmModelPrices(tx, projectRow.organizationId, modelNames);
        const spans = store.applyModelPrices(
          data.spans,
          priceRows.map((row) => ({
            model: row.model,
            inputPricePerMillion: Number(row.inputPricePerMillion),
            cachedInputPricePerMillion:
              row.cachedInputPricePerMillion === null
                ? null
                : Number(row.cachedInputPricePerMillion),
            outputPricePerMillion: Number(row.outputPricePerMillion),
          })),
        );
        await store.insertSpans(deps.clickhouse, spans);
        return Array.from(new Set(data.spans.map((span) => span.traceId)));
      },
    );

    if (traceIds === undefined) return;

    for (const traceId of traceIds) {
      await deps.queues.materialize.add(
        "materialize",
        { projectId: data.projectId, traceId },
        {
          delay: deps.materializeDelayMs,

          deduplication: {
            id: materializeJobId(data.projectId, traceId),
            keepLastIfActive: true,
          },
          removeOnComplete: true,
        },
      );
    }
    deps.logger.info({ jobId: job.id, spans: data.spans.length }, "ingested trace batch");
  };
}

export function createMaterializeTraceProcessor(deps: ProcessorDependencies) {
  const store = { ...defaultProcessorStore, ...deps.store };
  return async (job: Job<MaterializeTraceJob>) => {
    const data = materializeTraceJobSchema.parse(job.data);
    await store.withActiveProjectWrite(deps.postgres.db, data.projectId, () =>
      store.materializeTrace(deps.clickhouse, data.projectId, data.traceId),
    );
  };
}

export function createEvaluationProcessor(deps: ProcessorDependencies) {
  const store = { ...defaultProcessorStore, ...deps.store };
  return async (job: Job<IngestEvaluationsJob>) => {
    const data = ingestEvaluationsJobSchema.parse(job.data);
    await store.withActiveProjectWrite(deps.postgres.db, data.projectId, async () => {
      await store.insertEvaluations(deps.clickhouse, data.evaluations);
      await store.insertEvaluationRuns(deps.clickhouse, data.runs);
      deps.logger.info(
        { jobId: job.id, evaluations: data.evaluations.length, runs: data.runs.length },
        "ingested evaluation batch",
      );
    });
  };
}

export function createMaintenanceProcessor(deps: ProcessorDependencies) {
  const store = { ...defaultProcessorStore, ...deps.store };
  return async (job: Job<unknown>) => {
    if (job.name === "reconcile-retention") {
      const data = reconcileRetentionJobSchema.parse(job.data);
      const row = await findProjectRetention(deps.postgres.db, data.projectId);

      if (row === undefined) return;

      const retentionDays = row.retentionDays === "unlimited" ? null : Number(row.retentionDays);
      await store.reconcileProjectRetention(deps.clickhouse, data.projectId, retentionDays);
      return;
    }

    if (job.name === "delete-project") {
      const data = deleteProjectTelemetryJobSchema.parse(job.data);
      await deps.postgres.db.transaction(async (tx) => {
        const row = await lockDeletingProject(tx, data.projectId);

        if (row === undefined) return;

        await store.deleteProjectTelemetry(deps.clickhouse, data.projectId);
        await deleteProjectRow(tx, data.projectId);
      });
      return;
    }

    if (job.name === "delete-data") {
      const data = deleteDataJobSchema.parse(job.data);
      const request = await findDataDeletionRequest(deps.postgres.db, data.requestId);

      if (request === undefined || request.status === "completed") return;

      await updateDataDeletionRequestStatus(deps.postgres.db, request.id, {
        status: "running",
        startedAt: request.startedAt ?? new Date(),
        error: null,
      });
      try {
        await store.deleteTelemetryEntities(
          deps.clickhouse,
          request.projectId,
          request.entityType,
          request.entityIds,
        );
        await updateDataDeletionRequestStatus(deps.postgres.db, request.id, {
          status: "completed",
          completedAt: new Date(),
          error: null,
        });
      } catch (error) {
        const finalAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
        await updateDataDeletionRequestStatus(deps.postgres.db, request.id, {
          status: finalAttempt ? "failed" : "queued",
          completedAt: finalAttempt ? new Date() : null,
          error: error instanceof Error ? error.message.slice(0, 2_000) : "Unknown error",
        });
        throw error;
      }
      return;
    }

    throw new Error(`Unsupported maintenance job: ${job.name}`);
  };
}

export function createCostsProcessor(deps: ProcessorDependencies) {
  const store = { ...defaultProcessorStore, ...deps.store };
  return async (job: Job<unknown>) => {
    if (job.name !== "recalculate-model-costs") {
      throw new Error(`Unsupported cost job: ${job.name}`);
    }

    const data = recalculateModelCostsJobSchema.parse(job.data);
    const run = await findCostRecalculation(deps.postgres.db, data.recalculationId);

    if (run === undefined || run.status === "completed") return;

    await updateCostRecalculationStatus(deps.postgres.db, run.id, {
      status: "running",
      startedAt: new Date(),
      completedAt: null,
      error: null,
    });
    try {
      const projectRows = await listOrganizationProjectIds(deps.postgres.db, run.organizationId);
      const result = { affectedSpans: 0, affectedTraces: 0 };
      for (const row of projectRows) {
        const counts = await store.withActiveProjectWrite(deps.postgres.db, row.id, () =>
          store.recalculateModelCosts(deps.clickhouse, {
            projectIds: [row.id],
            prices: run.priceSnapshot,
            from: run.from?.toISOString() ?? null,
            to: run.to?.toISOString() ?? null,
          }),
        );

        if (counts !== undefined) {
          result.affectedSpans += counts.affectedSpans;
          result.affectedTraces += counts.affectedTraces;
        }
      }
      await updateCostRecalculationStatus(deps.postgres.db, run.id, {
        status: "completed",
        affectedSpans: String(result.affectedSpans),
        affectedTraces: String(result.affectedTraces),
        completedAt: new Date(),
        error: null,
      });
      deps.logger.info({ jobId: job.id, ...result }, "recalculated model costs");
    } catch (error) {
      const finalAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      await updateCostRecalculationStatus(deps.postgres.db, run.id, {
        status: finalAttempt ? "failed" : "queued",
        completedAt: finalAttempt ? new Date() : null,
        error: error instanceof Error ? error.message.slice(0, 2_000) : "Unknown worker error",
      });
      throw error;
    }
  };
}

export async function reconcileTerminalJobFailure(
  deps: Pick<ProcessorDependencies, "postgres" | "logger">,
  job: Job<unknown> | undefined,
  error: Error,
): Promise<void> {
  if (job === undefined) return;

  const maxAttempts = job.opts.attempts ?? 1;
  const stalled = error.message.toLowerCase().includes("stalled");

  if (!stalled && job.attemptsMade < maxAttempts) return;

  const message = error.message.slice(0, 2_000) || "Job failed";
  try {
    if (job.name === "recalculate-model-costs") {
      const parsed = recalculateModelCostsJobSchema.safeParse(job.data);

      if (!parsed.success) return;

      await failActiveCostRecalculation(deps.postgres.db, parsed.data.recalculationId, message);
      return;
    }

    if (job.name === "delete-data") {
      const parsed = deleteDataJobSchema.safeParse(job.data);

      if (!parsed.success) return;

      await failActiveDataDeletionRequest(deps.postgres.db, parsed.data.requestId, message);
      return;
    }

    if (job.name === "dispatch-alert") {
      const parsed = dispatchAlertJobSchema.safeParse(job.data);

      if (!parsed.success) return;

      await failPendingAlertDelivery(
        deps.postgres.db,
        parsed.data.deliveryId,
        Math.max(1, job.attemptsMade),
        message,
      );
    }
  } catch (reconcileError) {
    deps.logger.error(
      { err: reconcileError, jobId: job.id, jobName: job.name },
      "failed to reconcile terminal job status",
    );
  }
}
