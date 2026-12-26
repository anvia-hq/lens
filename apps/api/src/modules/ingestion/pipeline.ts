import { createHash } from "node:crypto";
import { type OtlpContentType, parseOtlpContentType } from "@lens/telemetry";
import { withinFixedWindowRateLimit } from "../../middleware/rate-limit.js";
import type { ApiMetrics } from "../../utils/metrics.js";
import { parseRetentionDays } from "../../utils/project.js";
import { parseBasicAuthorization } from "../../utils/security.js";
import type { ApiDependencies } from "../../utils/types.js";
import { IngestionBodyError, readIngestionBody } from "./body.js";
import { queueHasCapacity } from "./capacity.js";
import { type IngestionRejectionReason, recordIngestionRejection } from "./counters.js";
import { authenticateIngestionKey, recordProjectKeyUsage } from "./services.js";

export type NormalizedBatch = {
  accepted: number;
  empty: boolean;
  rejected: number;
  errors: string[];
  enqueue: (job: { projectId: string; ingestId: string; receivedAt: string }) => Promise<void>;
};

export type IngestionSignal = {
  label: string;
  invalidItemReason: IngestionRejectionReason;
  invalidRequestMessage: string;
  queue: Parameters<typeof queueHasCapacity>[0];
  rateLimitSubject: (projectId: string) => string;
  countAccepted: (count: number) => void;
  countRejected: (reason: IngestionRejectionReason, count: number) => void;
  normalize: (
    bytes: Uint8Array,
    contentType: OtlpContentType,
    options: { projectId: string; retentionDays: number | null },
  ) => NormalizedBatch;
  encodeResponse: (
    contentType: OtlpContentType,
    rejected: number,
    errorMessage: string,
  ) => Uint8Array;
};

export type IngestionPipelineOverrides = {
  authenticateIngestionKey?: typeof authenticateIngestionKey;
  recordProjectKeyUsage?: typeof recordProjectKeyUsage;
  withinFixedWindowRateLimit?: typeof withinFixedWindowRateLimit;
  parseOtlpContentType?: typeof parseOtlpContentType;
};

export type IngestionFailure = {
  ok: false;
  status: 400 | 401 | 413 | 415 | 429 | 503;
  code: string;
  message: string;
  headers?: Record<string, string>;
};

export type IngestionOutcome =
  | { ok: true; contentType: OtlpContentType; body: Uint8Array }
  | IngestionFailure;

export async function ingestTelemetry(
  deps: ApiDependencies,
  metrics: ApiMetrics,
  signal: IngestionSignal,
  request: Request,
  overrides?: IngestionPipelineOverrides,
): Promise<IngestionOutcome> {
  const authenticateKey = overrides?.authenticateIngestionKey ?? authenticateIngestionKey;
  const recordUsage = overrides?.recordProjectKeyUsage ?? recordProjectKeyUsage;
  const checkRateLimit = overrides?.withinFixedWindowRateLimit ?? withinFixedWindowRateLimit;
  const parseContentType = overrides?.parseOtlpContentType ?? parseOtlpContentType;
  const startedAt = performance.now();

  const countRejection = (reason: IngestionRejectionReason, count = 1) => {
    signal.countRejected(reason, count);
    void recordIngestionRejection(deps.redis, reason, count);
  };
  const reject = (
    reason: IngestionRejectionReason,
    failure: Omit<IngestionFailure, "ok">,
  ): IngestionFailure => {
    countRejection(reason);
    return { ok: false, ...failure };
  };

  const contentType = parseContentType(request.headers.get("content-type") ?? undefined);

  if (contentType === undefined) {
    return reject("content_type", {
      status: 415,
      code: "unsupported_media_type",
      message: "Use application/json or application/x-protobuf",
    });
  }

  const credentials = parseBasicAuthorization(request.headers.get("authorization") ?? undefined);

  if (credentials === undefined) {
    return reject("auth", {
      status: 401,
      code: "unauthorized",
      message: "Lens public and secret keys are required",
      headers: { "WWW-Authenticate": 'Basic realm="Lens ingestion"' },
    });
  }

  const key = await authenticateKey(
    deps.postgres.db,
    credentials.publicKey,
    credentials.secretKey,
    deps.config.INGESTION_KEY_PEPPER,
  );

  if (key === undefined || key.project.state !== "active") {
    return reject("auth", {
      status: 401,
      code: "unauthorized",
      message: "Invalid or revoked ingestion key",
    });
  }

  const projectId = key.project.id;
  const unavailable = (error: unknown, stage: string) => {
    deps.logger.warn({ err: error, projectId }, stage);
    return reject("queue_unavailable", {
      status: 503,
      code: "ingestion_unavailable",
      message: "Telemetry ingestion is unavailable",
      headers: { "Retry-After": "5" },
    });
  };

  let withinLimit: boolean;
  try {
    withinLimit = await checkRateLimit(
      deps.redis,
      "ingestion",
      signal.rateLimitSubject(projectId),
      deps.config.OTLP_RATE_LIMIT_PER_MINUTE,
    );
  } catch (error) {
    return unavailable(error, `${signal.label} rate limiter unavailable`);
  }

  if (!withinLimit) {
    return reject("rate_limit", {
      status: 429,
      code: "rate_limited",
      message: "Project ingestion rate limit exceeded",
      headers: { "Retry-After": "60" },
    });
  }

  let hasCapacity: boolean;
  try {
    hasCapacity = await queueHasCapacity(signal.queue, deps.config.INGESTION_QUEUE_MAX_WAITING);
  } catch (error) {
    return unavailable(error, `${signal.label} queue unavailable`);
  }

  if (!hasCapacity) {
    return reject("queue_capacity", {
      status: 503,
      code: "ingestion_busy",
      message: "Telemetry ingestion is temporarily busy",
      headers: { "Retry-After": "5" },
    });
  }

  let bytes: Uint8Array;
  try {
    bytes = await readIngestionBody(request, deps.config.OTLP_MAX_BODY_BYTES);
  } catch (error) {
    if (!(error instanceof IngestionBodyError)) throw error;

    return reject(error.reason, {
      status: bodyErrorStatus(error.code),
      code: error.code,
      message: error.message,
    });
  }

  let batch: NormalizedBatch;
  try {
    batch = signal.normalize(bytes, contentType, {
      projectId,
      retentionDays: parseRetentionDays(key.project.retentionDays),
    });
  } catch (error) {
    return reject("decode", {
      status: 400,
      code: "invalid_otlp",
      message: error instanceof Error ? error.message : signal.invalidRequestMessage,
    });
  }

  if (!batch.empty) {
    try {
      const ingestId = createHash("sha256").update(projectId).update(bytes).digest("hex");
      await batch.enqueue({ projectId, ingestId, receivedAt: new Date().toISOString() });
    } catch (error) {
      return unavailable(error, `failed to enqueue ${signal.label}`);
    }
    signal.countAccepted(batch.accepted);
  }

  if (batch.rejected > 0) countRejection(signal.invalidItemReason, batch.rejected);

  recordUsage(deps, key.apiKeyId, projectId);
  metrics.duration.observe((performance.now() - startedAt) / 1_000);
  return {
    ok: true,
    contentType,
    body: signal.encodeResponse(contentType, batch.rejected, batch.errors.slice(0, 3).join("; ")),
  };
}

function bodyErrorStatus(code: IngestionBodyError["code"]): 400 | 413 | 415 {
  if (code === "payload_too_large") return 413;

  if (code === "invalid_gzip") return 400;

  return 415;
}
