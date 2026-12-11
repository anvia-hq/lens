import type { EvaluationResult, EvaluationRun, JsonValue } from "@lens/contracts";
import {
  attributesRecord,
  optionalBooleanAttribute,
  optionalFiniteDecimalAttribute,
  optionalNumberAttribute,
  stringArrayAttribute,
  stringAttribute,
} from "./attributes.js";
import {
  evaluationDataType,
  evaluationHash,
  evaluationMetadata,
  evaluationOutcome,
  evaluationPayload,
  evaluationPayloadStatus,
  evaluationSource,
  isoAttribute,
  logTimestamp,
} from "./evaluation-fields.js";
import { createIngestionContext, type IngestionContext } from "./ingestion-context.js";
import type { NormalizeEvaluationsResult, NormalizeOptions } from "./normalization-types.js";
import {
  nullableValidSpanId,
  nullableValidTraceId,
  validSpanId,
  validTraceId,
} from "./otlp-validation.js";
import { environment, release, serviceName } from "./resource-fields.js";
import type { OtlpLogRecord, OtlpLogsExportRequest } from "./types.js";

const EVALUATION_EVENT = "gen_ai.evaluation.result";
const RUN_EVENTS = new Set(["anvia.eval.run.started", "anvia.eval.run.finished"]);

type RecordContext = {
  attributes: Record<string, JsonValue>;
  resourceAttributes: Record<string, JsonValue>;
  eventName: string;
  record: OtlpLogRecord;
  options: NormalizeOptions;
  ingestion: IngestionContext;
};

type NormalizedRecord =
  | { kind: "evaluation"; value: EvaluationResult }
  | { kind: "run"; value: EvaluationRun }
  | { kind: "ignored" }
  | { error: string; kind: "rejected" };

export function normalizeOtlpLogsRequest(
  request: OtlpLogsExportRequest,
  options: NormalizeOptions,
): NormalizeEvaluationsResult {
  const evaluations: EvaluationResult[] = [];
  const runs: EvaluationRun[] = [];
  const errors: string[] = [];
  const ingestion = createIngestionContext(options);
  let rejectedLogRecords = 0;
  let ignoredLogRecords = 0;

  for (const resourceLogs of request.resourceLogs) {
    const resourceAttributes = ingestion.redact(attributesRecord(resourceLogs.resource.attributes));
    for (const scopeLogs of resourceLogs.scopeLogs) {
      for (const record of scopeLogs.logRecords) {
        const attributes = ingestion.redact(attributesRecord(record.attributes));
        const eventName = record.eventName || stringAttribute(attributes, "event.name") || "";
        const normalized = normalizeLogRecord({
          attributes,
          resourceAttributes,
          eventName,
          record,
          options,
          ingestion,
        });

        if (normalized.kind === "evaluation") evaluations.push(normalized.value);
        else if (normalized.kind === "run") runs.push(normalized.value);
        else if (normalized.kind === "ignored") ignoredLogRecords += 1;
        else {
          rejectedLogRecords += 1;
          errors.push(normalized.error);
        }
      }
    }
  }

  return { evaluations, runs, rejectedLogRecords, ignoredLogRecords, errors };
}

function normalizeLogRecord(context: RecordContext): NormalizedRecord {
  if (RUN_EVENTS.has(context.eventName)) {
    const normalized = normalizeEvaluationRun(context);
    return typeof normalized === "string"
      ? { kind: "rejected", error: normalized }
      : { kind: "run", value: normalized };
  }

  if (context.eventName !== EVALUATION_EVENT) return { kind: "ignored" };

  const normalized = normalizeEvaluationResult(context);
  return typeof normalized === "string"
    ? { kind: "rejected", error: normalized }
    : { kind: "evaluation", value: normalized };
}

const MAX_IDENTIFIER_LENGTH = 128;
const MAX_UINT32 = 4_294_967_295;

function optionalPositiveUint32(attributes: Record<string, JsonValue>, key: string): number | null {
  const value = optionalNumberAttribute(attributes, [key]);
  return value !== undefined && value >= 1 && value <= MAX_UINT32 ? value : null;
}

function normalizeEvaluationResult(context: RecordContext): EvaluationResult | string {
  const metricName = stringAttribute(context.attributes, "gen_ai.evaluation.name");

  if (metricName === null) return "Evaluation log is missing gen_ai.evaluation.name";

  if (metricName.length > MAX_IDENTIFIER_LENGTH) {
    return "Evaluation gen_ai.evaluation.name exceeds maximum length";
  }

  const timestamp = logTimestamp(
    context.record.timeUnixNano,
    context.record.observedTimeUnixNano,
    context.ingestion.now,
  );

  if (timestamp === undefined) return `Evaluation ${metricName} has an invalid timestamp`;

  const traceId = validTraceId(context.record.traceId)
    ? context.record.traceId
    : nullableValidTraceId(stringAttribute(context.attributes, "anvia.eval.target.trace_id"));
  const observationId = validSpanId(context.record.spanId)
    ? context.record.spanId
    : nullableValidSpanId(stringAttribute(context.attributes, "anvia.eval.target.observation_id"));
  const scoreLabel = stringAttribute(context.attributes, "gen_ai.evaluation.score.label");
  const dataType = evaluationDataType(stringAttribute(context.attributes, "anvia.eval.data_type"));
  const numericValue = optionalFiniteDecimalAttribute(context.attributes, [
    "gen_ai.evaluation.score.value",
  ]);
  const suiteName = stringAttribute(context.attributes, "anvia.eval.suite.name") ?? "unspecified";

  if (suiteName.length > MAX_IDENTIFIER_LENGTH) {
    return `Evaluation ${metricName} has an invalid anvia.eval.suite.name`;
  }

  const caseId = stringAttribute(context.attributes, "anvia.eval.case.id");

  if (caseId !== null && caseId.length > MAX_IDENTIFIER_LENGTH) {
    return `Evaluation ${metricName} has an invalid anvia.eval.case.id`;
  }

  const trial = optionalPositiveUint32(context.attributes, "anvia.eval.trial");
  const trialCount = optionalPositiveUint32(context.attributes, "anvia.eval.trial_count");
  const cached = optionalBooleanAttribute(context.attributes, "anvia.eval.cached");
  const metricProvider = stringAttribute(context.attributes, "anvia.eval.metric.provider");
  const metricModel = stringAttribute(context.attributes, "anvia.eval.metric.model");
  const runId = stringAttribute(context.attributes, "anvia.eval.run.id");

  if (runId !== null && runId.length > MAX_IDENTIFIER_LENGTH) {
    return `Evaluation ${metricName} has an invalid anvia.eval.run.id`;
  }

  const responseId = stringAttribute(context.attributes, "gen_ai.response.id");

  if (responseId !== null && responseId.length > MAX_IDENTIFIER_LENGTH) {
    return `Evaluation ${metricName} has an invalid gen_ai.response.id`;
  }

  const id =
    stringAttribute(context.attributes, "anvia.eval.id") ??
    (trial !== null
      ? evaluationHash(
          context.options.projectId,
          traceId,
          observationId,
          timestamp,
          suiteName,
          caseId,
          metricName,
          String(trial),
        )
      : evaluationHash(
          context.options.projectId,
          traceId,
          observationId,
          timestamp,
          suiteName,
          caseId,
          metricName,
        ));

  if (id.length > MAX_IDENTIFIER_LENGTH) {
    return `Evaluation ${metricName} has an invalid anvia.eval.id`;
  }

  return {
    projectId: context.options.projectId,
    id,
    runId,
    timestamp,
    traceId,
    observationId,
    responseId,
    suiteName,
    caseId,
    trial,
    trialCount,
    cached,
    metricName,
    metricProvider,
    metricModel,
    outcome: evaluationOutcome(
      stringAttribute(context.attributes, "anvia.eval.outcome"),
      scoreLabel,
    ),
    dataType,
    numericValue: numericValue ?? null,
    categoricalValue: dataType === "CATEGORICAL" || numericValue === undefined ? scoreLabel : null,
    explanation: stringAttribute(context.attributes, "gen_ai.evaluation.explanation"),
    payload: evaluationPayload(context.attributes),
    payloadStatus: evaluationPayloadStatus(context.attributes),
    configId: stringAttribute(context.attributes, "anvia.eval.config_id"),
    serviceName: serviceName(context.attributes, context.resourceAttributes),
    environment: environment(context.attributes, context.resourceAttributes),
    release: release(context.attributes, context.resourceAttributes),
    metadata: evaluationMetadata(context.attributes),
    source: evaluationSource(stringAttribute(context.attributes, "anvia.eval.source")),
    reviewer: null,
    expiresAt: context.ingestion.expiresAt,
    ingestedAt: context.ingestion.ingestedAt,
    ingestVersion: context.ingestion.nextIngestVersion(),
  };
}

function resolveRunStatus(
  terminal: boolean,
  rawStatus: string | null,
): EvaluationRun["status"] | undefined {
  if (!terminal) return "running";

  if (rawStatus === "failed" || rawStatus === "completed") return rawStatus;

  return undefined;
}

function resolveTerminalTimestamp(
  timeUnixNano: string,
  observedTimeUnixNano: string,
  logTime: string,
): bigint {
  if (timeUnixNano !== "0") return BigInt(timeUnixNano);

  if (observedTimeUnixNano !== "0") return BigInt(observedTimeUnixNano);

  return BigInt(Date.parse(logTime)) * 1_000_000n;
}

function normalizeEvaluationRun(context: RecordContext): EvaluationRun | string {
  const id = stringAttribute(context.attributes, "anvia.eval.run.id");

  if (id === null || id.length > 128) {
    return "Evaluation run is missing a valid anvia.eval.run.id";
  }

  const suiteName = stringAttribute(context.attributes, "anvia.eval.suite.name");

  if (suiteName === null || suiteName.length > MAX_IDENTIFIER_LENGTH) {
    return `Evaluation run ${id} is missing a valid anvia.eval.suite.name`;
  }

  const logTime = logTimestamp(
    context.record.timeUnixNano,
    context.record.observedTimeUnixNano,
    context.ingestion.now,
  );

  if (logTime === undefined) return `Evaluation run ${id} has an invalid timestamp`;

  const terminal = context.eventName === "anvia.eval.run.finished";
  const rawStatus = stringAttribute(context.attributes, "anvia.eval.run.status");
  const status = resolveRunStatus(terminal, rawStatus);

  if (status === undefined) return `Evaluation run ${id} has an invalid terminal status`;

  let stateVersion: EvaluationRun["stateVersion"] = 1;

  if (terminal) {
    const { timeUnixNano, observedTimeUnixNano } = context.record;
    const timestamp = resolveTerminalTimestamp(timeUnixNano, observedTimeUnixNano, logTime);

    if (timestamp < 0n || timestamp > 18_446_744_073_709_551_615n) {
      return `Evaluation run ${id} has an invalid timestamp`;
    }

    stateVersion = (timestamp > 2n ? timestamp : 3n).toString();
  }

  const metadata = context.attributes["anvia.eval.run.metadata"];
  return {
    projectId: context.options.projectId,
    id,
    status,
    suiteName,
    startedAt: isoAttribute(context.attributes, "anvia.eval.run.started_at") ?? logTime,
    completedAt: terminal
      ? (isoAttribute(context.attributes, "anvia.eval.run.completed_at") ?? logTime)
      : null,
    durationMs: terminal
      ? (optionalNumberAttribute(context.attributes, ["anvia.eval.run.duration_ms"]) ?? 0)
      : null,
    caseCount: optionalNumberAttribute(context.attributes, ["anvia.eval.run.case_count"]) ?? 0,
    metricNames: stringArrayAttribute(context.attributes, "anvia.eval.run.metric_names"),
    passed: terminal
      ? (optionalNumberAttribute(context.attributes, ["anvia.eval.run.passed"]) ?? null)
      : null,
    failed: terminal
      ? (optionalNumberAttribute(context.attributes, ["anvia.eval.run.failed"]) ?? null)
      : null,
    invalid: terminal
      ? (optionalNumberAttribute(context.attributes, ["anvia.eval.run.invalid"]) ?? null)
      : null,
    serviceName: serviceName(context.attributes, context.resourceAttributes),
    environment: environment(context.attributes, context.resourceAttributes),
    release: release(context.attributes, context.resourceAttributes),
    datasetName: stringAttribute(context.attributes, "anvia.eval.run.dataset.name"),
    datasetVersion: stringAttribute(context.attributes, "anvia.eval.run.dataset.version"),
    promptName: stringAttribute(context.attributes, "anvia.eval.run.prompt.name"),
    promptVersion: stringAttribute(context.attributes, "anvia.eval.run.prompt.version"),
    metadata:
      typeof metadata === "object" && metadata !== null && !Array.isArray(metadata) ? metadata : {},
    expiresAt: context.ingestion.expiresAt,
    ingestedAt: context.ingestion.ingestedAt,
    ingestVersion: context.ingestion.nextIngestVersion(),
    stateVersion,
  };
}
