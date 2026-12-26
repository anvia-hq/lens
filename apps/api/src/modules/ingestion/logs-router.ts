import {
  decodeOtlpLogsRequest,
  encodeOtlpLogsResponse,
  normalizeOtlpLogsRequest,
} from "@lens/telemetry";
import type { ApiMetrics } from "../../utils/metrics.js";
import type { ApiDependencies } from "../../utils/types.js";
import { enqueueIngestJob } from "./enqueue.js";
import { createOtlpRouter } from "./otlp-router.js";
import type { IngestionPipelineOverrides } from "./pipeline.js";

export type LogsIngestionRouterOverrides = IngestionPipelineOverrides & {
  decodeOtlpLogsRequest?: typeof decodeOtlpLogsRequest;
  encodeOtlpLogsResponse?: typeof encodeOtlpLogsResponse;
  normalizeOtlpLogsRequest?: typeof normalizeOtlpLogsRequest;
};

export const createLogsIngestionRouter = (
  deps: ApiDependencies,
  metrics: ApiMetrics,
  overrides?: LogsIngestionRouterOverrides,
) => {
  const decodeRequest = overrides?.decodeOtlpLogsRequest ?? decodeOtlpLogsRequest;
  const normalizeRequest = overrides?.normalizeOtlpLogsRequest ?? normalizeOtlpLogsRequest;
  return createOtlpRouter(
    deps,
    metrics,
    {
      label: "evaluations",
      invalidItemReason: "invalid_evaluation",
      invalidRequestMessage: "Invalid OTLP logs request",
      queue: deps.queues.evaluations,
      rateLimitSubject: (projectId) => `${projectId}:logs`,
      countAccepted: (count) => metrics.evaluationsAccepted.inc(count),
      countRejected: (reason, count) => metrics.evaluationLogsRejected.inc({ reason }, count),
      normalize: (bytes, contentType, options) => {
        const { evaluations, runs, rejectedLogRecords, errors } = normalizeRequest(
          decodeRequest(bytes, contentType),
          options,
        );
        return {
          accepted: evaluations.length,
          empty: evaluations.length === 0 && runs.length === 0,
          rejected: rejectedLogRecords,
          errors,
          enqueue: (job) =>
            enqueueIngestJob(
              deps.queues.evaluations,
              "ingest",
              { ...job, evaluations, runs },
              `evaluations-${job.ingestId}`,
            ),
        };
      },
      encodeResponse: overrides?.encodeOtlpLogsResponse ?? encodeOtlpLogsResponse,
    },
    overrides,
  );
};
