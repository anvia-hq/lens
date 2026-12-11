import { createHash } from "node:crypto";
import {
  decodeOtlpRequest,
  encodeOtlpResponse,
  normalizeOtlpRequest,
  parseOtlpContentType,
} from "@lens/telemetry";
import { Hono } from "hono";
import { apiError } from "../../middleware/http.js";
import type { ApiMetrics } from "../../utils/metrics.js";
import { parseRetentionDays } from "../../utils/project.js";
import { withinFixedWindowRateLimit } from "../../middleware/rate-limit.js";
import { parseBasicAuthorization } from "../../utils/security.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { IngestionBodyError, readIngestionBody } from "./body.js";
import { queueHasCapacity } from "./capacity.js";
import { recordIngestionRejection } from "./counters.js";
import { enqueueIngestJob } from "./enqueue.js";
import { authenticateIngestionKey, recordProjectKeyUsage } from "./services.js";

export type IngestionRouterOverrides = {
  authenticateIngestionKey?: typeof authenticateIngestionKey;
  recordProjectKeyUsage?: typeof recordProjectKeyUsage;
  withinFixedWindowRateLimit?: typeof withinFixedWindowRateLimit;
  decodeOtlpRequest?: typeof decodeOtlpRequest;
  encodeOtlpResponse?: typeof encodeOtlpResponse;
  normalizeOtlpRequest?: typeof normalizeOtlpRequest;
  parseOtlpContentType?: typeof parseOtlpContentType;
};

export const createIngestionRouter = (
  deps: ApiDependencies,
  metrics: ApiMetrics,
  overrides?: IngestionRouterOverrides,
) => {
  const authenticateKey = overrides?.authenticateIngestionKey ?? authenticateIngestionKey;
  const recordUsage = overrides?.recordProjectKeyUsage ?? recordProjectKeyUsage;
  const checkRateLimit = overrides?.withinFixedWindowRateLimit ?? withinFixedWindowRateLimit;
  const decodeRequest = overrides?.decodeOtlpRequest ?? decodeOtlpRequest;
  const encodeResponse = overrides?.encodeOtlpResponse ?? encodeOtlpResponse;
  const normalizeRequest = overrides?.normalizeOtlpRequest ?? normalizeOtlpRequest;
  const parseContentType = overrides?.parseOtlpContentType ?? parseOtlpContentType;
  return new Hono<AppEnv>().post("/", async (c) => {
    const startedAt = performance.now();
    const contentType = parseContentType(c.req.header("content-type"));

    if (contentType === undefined) {
      metrics.rejected.inc({ reason: "content_type" });
      void recordIngestionRejection(deps.redis, "content_type");
      return apiError(
        c,
        415,
        "unsupported_media_type",
        "Use application/json or application/x-protobuf",
      );
    }

    const credentials = parseBasicAuthorization(c.req.header("authorization"));

    if (credentials === undefined) {
      c.header("WWW-Authenticate", 'Basic realm="Lens ingestion"');
      return apiError(c, 401, "unauthorized", "Langfuse public and secret keys are required");
    }

    const key = await authenticateKey(
      deps.postgres.db,
      credentials.publicKey,
      credentials.secretKey,
      deps.config.INGESTION_KEY_PEPPER,
    );

    if (key === undefined || key.project.state !== "active") {
      metrics.rejected.inc({ reason: "auth" });
      void recordIngestionRejection(deps.redis, "auth");
      return apiError(c, 401, "unauthorized", "Invalid or revoked ingestion key");
    }

    let withinLimit: boolean;
    try {
      withinLimit = await checkRateLimit(
        deps.redis,
        "ingestion",
        key.project.id,
        deps.config.OTLP_RATE_LIMIT_PER_MINUTE,
      );
    } catch (error) {
      metrics.rejected.inc({ reason: "queue_unavailable" });
      void recordIngestionRejection(deps.redis, "queue_unavailable");
      deps.logger.warn(
        { err: error, projectId: key.project.id },
        "ingestion rate limiter unavailable",
      );
      c.header("Retry-After", "5");
      return apiError(c, 503, "ingestion_unavailable", "Telemetry ingestion is unavailable");
    }

    if (!withinLimit) {
      metrics.rejected.inc({ reason: "rate_limit" });
      void recordIngestionRejection(deps.redis, "rate_limit");
      c.header("Retry-After", "60");
      return apiError(c, 429, "rate_limited", "Project ingestion rate limit exceeded");
    }

    try {
      if (!(await queueHasCapacity(deps.queues.ingest, deps.config.INGESTION_QUEUE_MAX_WAITING))) {
        metrics.rejected.inc({ reason: "queue_capacity" });
        void recordIngestionRejection(deps.redis, "queue_capacity");
        c.header("Retry-After", "5");
        return apiError(c, 503, "ingestion_busy", "Telemetry ingestion is temporarily busy");
      }
    } catch (error) {
      metrics.rejected.inc({ reason: "queue_unavailable" });
      void recordIngestionRejection(deps.redis, "queue_unavailable");
      deps.logger.warn({ err: error, projectId: key.project.id }, "ingestion queue unavailable");
      c.header("Retry-After", "5");
      return apiError(c, 503, "ingestion_unavailable", "Telemetry ingestion is unavailable");
    }

    let bytes: Uint8Array;
    try {
      bytes = await readIngestionBody(c.req.raw, deps.config.OTLP_MAX_BODY_BYTES);
    } catch (error) {
      if (!(error instanceof IngestionBodyError)) throw error;

      metrics.rejected.inc({ reason: error.reason });
      void recordIngestionRejection(deps.redis, error.reason);
      const status = ingestionBodyErrorStatus(error.code);
      return apiError(c, status, error.code, error.message);
    }

    let normalized: ReturnType<typeof normalizeOtlpRequest>;
    try {
      normalized = normalizeRequest(decodeRequest(bytes, contentType), {
        projectId: key.project.id,
        retentionDays: parseRetentionDays(key.project.retentionDays),
      });
    } catch (error) {
      metrics.rejected.inc({ reason: "decode" });
      void recordIngestionRejection(deps.redis, "decode");
      return apiError(
        c,
        400,
        "invalid_otlp",
        error instanceof Error ? error.message : "Invalid OTLP request",
      );
    }

    if (normalized.spans.length > 0) {
      try {
        const ingestId = createHash("sha256").update(key.project.id).update(bytes).digest("hex");
        await enqueueIngestJob(
          deps.queues.ingest,
          "ingest",
          {
            projectId: key.project.id,
            ingestId,
            receivedAt: new Date().toISOString(),
            spans: normalized.spans,
          },
          `ingest-${ingestId}`,
        );
        metrics.accepted.inc(normalized.spans.length);
      } catch (error) {
        metrics.rejected.inc({ reason: "queue_unavailable" });
        void recordIngestionRejection(deps.redis, "queue_unavailable");
        deps.logger.warn({ err: error, projectId: key.project.id }, "failed to enqueue telemetry");
        c.header("Retry-After", "5");
        return apiError(c, 503, "ingestion_unavailable", "Telemetry ingestion is unavailable");
      }
    }

    if (normalized.rejectedSpans > 0) {
      metrics.rejected.inc({ reason: "invalid_span" }, normalized.rejectedSpans);
      void recordIngestionRejection(deps.redis, "invalid_span", normalized.rejectedSpans);
    }

    recordUsage(deps, key.apiKeyId, key.project.id);
    metrics.duration.observe((performance.now() - startedAt) / 1_000);
    const response = encodeResponse(
      contentType,
      normalized.rejectedSpans,
      normalized.errors.slice(0, 3).join("; "),
    );
    return new Response(response as BodyInit, {
      status: 200,
      headers: { "Content-Type": contentType },
    });
  });
};

function ingestionBodyErrorStatus(code: IngestionBodyError["code"]): 400 | 413 | 415 {
  if (code === "payload_too_large") return 413;

  if (code === "invalid_gzip") return 400;

  return 415;
}
