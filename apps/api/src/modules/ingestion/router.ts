import { decodeOtlpRequest, encodeOtlpResponse, normalizeOtlpRequest } from "@lens/telemetry";
import type { ApiMetrics } from "../../utils/metrics.js";
import type { ApiDependencies } from "../../utils/types.js";
import { enqueueIngestJob } from "./enqueue.js";
import { createOtlpRouter } from "./otlp-router.js";
import type { IngestionPipelineOverrides } from "./pipeline.js";

export type IngestionRouterOverrides = IngestionPipelineOverrides & {
  decodeOtlpRequest?: typeof decodeOtlpRequest;
  encodeOtlpResponse?: typeof encodeOtlpResponse;
  normalizeOtlpRequest?: typeof normalizeOtlpRequest;
};

export const createIngestionRouter = (
  deps: ApiDependencies,
  metrics: ApiMetrics,
  overrides?: IngestionRouterOverrides,
) => {
  const decodeRequest = overrides?.decodeOtlpRequest ?? decodeOtlpRequest;
  const normalizeRequest = overrides?.normalizeOtlpRequest ?? normalizeOtlpRequest;
  return createOtlpRouter(
    deps,
    metrics,
    {
      label: "telemetry",
      invalidItemReason: "invalid_span",
      invalidRequestMessage: "Invalid OTLP request",
      queue: deps.queues.ingest,
      rateLimitSubject: (projectId) => projectId,
      countAccepted: (count) => metrics.accepted.inc(count),
      countRejected: (reason, count) => metrics.rejected.inc({ reason }, count),
      normalize: (bytes, contentType, options) => {
        const { spans, rejectedSpans, errors } = normalizeRequest(
          decodeRequest(bytes, contentType),
          options,
        );
        return {
          accepted: spans.length,
          empty: spans.length === 0,
          rejected: rejectedSpans,
          errors,
          enqueue: (job) =>
            enqueueIngestJob(
              deps.queues.ingest,
              "ingest",
              { ...job, spans },
              `ingest-${job.ingestId}`,
            ),
        };
      },
      encodeResponse: overrides?.encodeOtlpResponse ?? encodeOtlpResponse,
    },
    overrides,
  );
};
