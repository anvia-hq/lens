import { createHash } from "node:crypto";
import {
  decodeOtlpLogsRequest,
  encodeOtlpLogsResponse,
  normalizeOtlpLogsRequest,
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
import { enqueueIngestJob } from "./enqueue.js";
import { authenticateIngestionKey, recordProjectKeyUsage } from "./services.js";

export type LogsIngestionRouterOverrides = {
  authenticateIngestionKey?: typeof authenticateIngestionKey;
  recordProjectKeyUsage?: typeof recordProjectKeyUsage;
  withinFixedWindowRateLimit?: typeof withinFixedWindowRateLimit;
  decodeOtlpLogsRequest?: typeof decodeOtlpLogsRequest;
  encodeOtlpLogsResponse?: typeof encodeOtlpLogsResponse;
  normalizeOtlpLogsRequest?: typeof normalizeOtlpLogsRequest;
  parseOtlpContentType?: typeof parseOtlpContentType;
};

export const createLogsIngestionRouter = (
  deps: ApiDependencies,
  metrics: ApiMetrics,
  overrides?: LogsIngestionRouterOverrides,
) => {
  const authenticateKey = overrides?.authenticateIngestionKey ?? authenticateIngestionKey;
  const recordUsage = overrides?.recordProjectKeyUsage ?? recordProjectKeyUsage;
  const checkRateLimit = overrides?.withinFixedWindowRateLimit ?? withinFixedWindowRateLimit;
  const decodeRequest = overrides?.decodeOtlpLogsRequest ?? decodeOtlpLogsRequest;
  const encodeResponse = overrides?.encodeOtlpLogsResponse ?? encodeOtlpLogsResponse;
  const normalizeRequest = overrides?.normalizeOtlpLogsRequest ?? normalizeOtlpLogsRequest;
  const parseContentType = overrides?.parseOtlpContentType ?? parseOtlpContentType;
  return new Hono<AppEnv>().post("/", async (c) => {
    const startedAt = performance.now();
    const contentType = parseContentType(c.req.header("content-type"));

    if (contentType === undefined) {
      metrics.evaluationLogsRejected.inc({ reason: "content_type" });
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
      return apiError(c, 401, "unauthorized", "Lens public and secret keys are required");
    }

    const key = await authenticateKey(
      deps.postgres.db,
      credentials.publicKey,
      credentials.secretKey,
      deps.config.INGESTION_KEY_PEPPER,
    );

    if (key === undefined || key.project.state !== "active") {
      metrics.evaluationLogsRejected.inc({ reason: "auth" });
      return apiError(c, 401, "unauthorized", "Invalid or revoked ingestion key");
    }

    let withinLimit: boolean;
    try {
      withinLimit = await checkRateLimit(
        deps.redis,
        "ingestion",
        `${key.project.id}:logs`,
        deps.config.OTLP_RATE_LIMIT_PER_MINUTE,
      );
    } catch (error) {
      metrics.evaluationLogsRejected.inc({ reason: "queue_unavailable" });
      deps.logger.warn(
        { err: error, projectId: key.project.id },
        "evaluation logs rate limiter unavailable",
      );
      c.header("Retry-After", "5");
      return apiError(c, 503, "ingestion_unavailable", "Telemetry ingestion is unavailable");
    }

    if (!withinLimit) {
      metrics.evaluationLogsRejected.inc({ reason: "rate_limit" });
      c.header("Retry-After", "60");
      return apiError(c, 429, "rate_limited", "Project ingestion rate limit exceeded");
    }

    try {
      if (
        !(await queueHasCapacity(deps.queues.evaluations, deps.config.INGESTION_QUEUE_MAX_WAITING))
      ) {
        metrics.evaluationLogsRejected.inc({ reason: "queue_capacity" });
        c.header("Retry-After", "5");
        return apiError(c, 503, "ingestion_busy", "Telemetry ingestion is temporarily busy");
      }
    } catch (error) {
      metrics.evaluationLogsRejected.inc({ reason: "queue_unavailable" });
      deps.logger.warn({ err: error, projectId: key.project.id }, "ingestion queue unavailable");
      c.header("Retry-After", "5");
      return apiError(c, 503, "ingestion_unavailable", "Telemetry ingestion is unavailable");
    }

    let bytes: Uint8Array;
    try {
      bytes = await readIngestionBody(c.req.raw, deps.config.OTLP_MAX_BODY_BYTES);
    } catch (error) {
      if (!(error instanceof IngestionBodyError)) throw error;

      metrics.evaluationLogsRejected.inc({ reason: error.reason });
      const status = ingestionBodyErrorStatus(error.code);
      return apiError(c, status, error.code, error.message);
    }

    let normalized: ReturnType<typeof normalizeOtlpLogsRequest>;
    try {
      normalized = normalizeRequest(decodeRequest(bytes, contentType), {
        projectId: key.project.id,
        retentionDays: parseRetentionDays(key.project.retentionDays),
      });
    } catch (error) {
      metrics.evaluationLogsRejected.inc({ reason: "decode" });
      return apiError(
        c,
        400,
        "invalid_otlp",
        error instanceof Error ? error.message : "Invalid OTLP logs request",
      );
    }

    if (normalized.evaluations.length > 0 || normalized.runs.length > 0) {
      try {
        const ingestId = createHash("sha256").update(key.project.id).update(bytes).digest("hex");
        await enqueueIngestJob(
          deps.queues.evaluations,
          "ingest",
          {
            projectId: key.project.id,
            ingestId,
            receivedAt: new Date().toISOString(),
            evaluations: normalized.evaluations,
            runs: normalized.runs,
          },
          `evaluations-${ingestId}`,
        );
        metrics.evaluationsAccepted.inc(normalized.evaluations.length);
      } catch (error) {
        metrics.evaluationLogsRejected.inc({ reason: "queue_unavailable" });
        deps.logger.warn(
          { err: error, projectId: key.project.id },
          "failed to enqueue evaluations",
        );
        c.header("Retry-After", "5");
        return apiError(c, 503, "ingestion_unavailable", "Telemetry ingestion is unavailable");
      }
    }

    if (normalized.rejectedLogRecords > 0) {
      metrics.evaluationLogsRejected.inc(
        { reason: "invalid_evaluation" },
        normalized.rejectedLogRecords,
      );
    }

    recordUsage(deps, key.apiKeyId, key.project.id);
    metrics.duration.observe((performance.now() - startedAt) / 1_000);
    const response = encodeResponse(
      contentType,
      normalized.rejectedLogRecords,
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
