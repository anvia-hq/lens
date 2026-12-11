import { createHash } from "node:crypto";
import type { ClickHouseClient } from "@clickhouse/client";
import type {
  InsightItem,
  InsightSampleTrace,
  InsightSeverity,
  MetricsRangePreset,
  ProjectInsights,
} from "@lens/contracts";
import { queryProjectLastEventAt } from "./ingestion-health-store.js";
import { readCancellation } from "./read-cancellation.js";
import { clickHouseDateTimeParam, ensureIso, numeric } from "./values.js";

const PRESET_DURATION_MS: Record<MetricsRangePreset, number> = {
  "24h": 86_400_000,
  "7d": 604_800_000,
  "30d": 2_592_000_000,
};

const SEVERITY_ORDER: Record<InsightSeverity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

type RawRow = Record<string, unknown>;

type DraftInsight = Omit<InsightItem, "sampleTraces"> & {
  sampleTraceIds: string[];
};

export async function queryProjectInsights(
  client: ClickHouseClient,
  projectId: string,
  preset: MetricsRangePreset,
  now = new Date(),
  signal?: AbortSignal,
): Promise<ProjectInsights> {
  const durationMs = PRESET_DURATION_MS[preset];
  const toMs = now.getTime();
  const fromMs = toMs - durationMs;
  const range = {
    preset,
    from: new Date(fromMs).toISOString(),
    to: new Date(toMs).toISOString(),
    previousFrom: new Date(fromMs - durationMs).toISOString(),
    previousTo: new Date(fromMs).toISOString(),
  };
  const params = {
    projectId,
    from: clickHouseDateTimeParam(range.from),
    to: clickHouseDateTimeParam(range.to),
    previousFrom: clickHouseDateTimeParam(range.previousFrom),
  };

  const [
    totalsRows,
    loopRows,
    silentErrorRows,
    errorClusterRows,
    latencyRows,
    tokenSpikeRows,
    evalRows,
    lastEventAt,
  ] = await Promise.all([
    runQuery(
      client,
      `SELECT count() AS traces, sum(span_count) AS spans
       FROM trace_summaries FINAL
       WHERE project_id = {projectId:UUID}
         AND started_at >= {from:DateTime64(3)} AND started_at <= {to:DateTime64(3)}`,
      params,
      signal,
    ),
    runQuery(
      client,
      `SELECT
         service_name,
         tool_name,
         count() AS affected_traces,
         sum(calls_in_trace) AS total_calls,
         max(calls_in_trace) AS max_calls,
         min(first_start) AS first_seen,
         max(last_start) AS last_seen,
         groupArray(5)(trace_id) AS sample_trace_ids
       FROM (
         SELECT
           toString(trace_id) AS trace_id,
           service_name,
           name AS tool_name,
           count() AS calls_in_trace,
           min(start_time) AS first_start,
           max(start_time) AS last_start
         FROM spans FINAL
         WHERE project_id = {projectId:UUID}
           AND observation_kind = 'tool'
           AND start_time >= {from:DateTime64(3)} AND start_time <= {to:DateTime64(3)}
         GROUP BY trace_id, service_name, name
         HAVING calls_in_trace >= 3
       )
       GROUP BY service_name, tool_name
       ORDER BY affected_traces DESC, max_calls DESC
       LIMIT 6`,
      params,
      signal,
    ),
    runQuery(
      client,
      `SELECT
         s.service_name AS service_name,
         s.name AS tool_name,
         uniqExact(toString(s.trace_id)) AS affected_traces,
         count() AS total_errors,
         anyIf(s.status_message, s.status_message != '') AS sample_message,
         min(s.start_time) AS first_seen,
         max(s.start_time) AS last_seen,
         groupUniqArray(5)(toString(s.trace_id)) AS sample_trace_ids
       FROM spans AS s FINAL
       INNER JOIN (
         SELECT trace_id
         FROM trace_summaries FINAL
         WHERE project_id = {projectId:UUID}
           AND status = 'ok'
           AND started_at >= {from:DateTime64(3)} AND started_at <= {to:DateTime64(3)}
       ) AS ts ON s.trace_id = ts.trace_id
       WHERE s.project_id = {projectId:UUID}
         AND s.observation_kind = 'tool'
         AND s.status = 'error'
         AND s.start_time >= {from:DateTime64(3)} AND s.start_time <= {to:DateTime64(3)}
       GROUP BY s.service_name, s.name
       ORDER BY affected_traces DESC, total_errors DESC
       LIMIT 6`,
      params,
      signal,
    ),
    runQuery(
      client,
      `SELECT
         s.service_name AS service_name,
         s.name AS span_name,
         if(s.status_message != '', s.status_message, 'Unhandled span error') AS error_message,
         any(s.observation_kind) AS observation_kind,
         anyIf(s.model, s.model IS NOT NULL AND s.model != '') AS model,
         uniqExact(toString(s.trace_id)) AS affected_traces,
         count() AS total_errors,
         min(s.start_time) AS first_seen,
         max(s.start_time) AS last_seen,
         groupUniqArray(5)(toString(s.trace_id)) AS sample_trace_ids
       FROM spans AS s FINAL
       INNER JOIN (
         SELECT trace_id
         FROM trace_summaries FINAL
         WHERE project_id = {projectId:UUID}
           AND status = 'error'
           AND started_at >= {from:DateTime64(3)} AND started_at <= {to:DateTime64(3)}
       ) AS ts ON s.trace_id = ts.trace_id
       WHERE s.project_id = {projectId:UUID}
         AND s.status = 'error'
         AND s.start_time >= {from:DateTime64(3)} AND s.start_time <= {to:DateTime64(3)}
       GROUP BY s.service_name, s.name, error_message
       HAVING affected_traces >= 2
       ORDER BY affected_traces DESC, total_errors DESC
       LIMIT 8`,
      params,
      signal,
    ),
    runQuery(
      client,
      `SELECT
         service_name,
         countIf(started_at >= {from:DateTime64(3)}) AS current_traces,
         countIf(started_at < {from:DateTime64(3)}) AS previous_traces,
         quantileTDigestIf(0.95)(duration_ms, started_at >= {from:DateTime64(3)}) AS current_p95,
         quantileTDigestIf(0.95)(duration_ms, started_at < {from:DateTime64(3)}) AS previous_p95,
         minIf(started_at, started_at >= {from:DateTime64(3)}) AS first_seen,
         maxIf(started_at, started_at >= {from:DateTime64(3)}) AS last_seen,
         groupArrayIf(5)(toString(trace_id), started_at >= {from:DateTime64(3)}) AS sample_trace_ids
       FROM trace_summaries FINAL
       WHERE project_id = {projectId:UUID}
         AND started_at >= {previousFrom:DateTime64(3)} AND started_at <= {to:DateTime64(3)}
       GROUP BY service_name
       HAVING current_traces >= 4 AND previous_traces >= 4
         AND previous_p95 > 0
         AND current_p95 >= previous_p95 * 1.35
         AND (current_p95 - previous_p95) >= 500
       ORDER BY (current_p95 - previous_p95) DESC
       LIMIT 4`,
      params,
      signal,
    ),
    runQuery(
      client,
      `WITH stats AS (
         SELECT
           count() AS total_cnt,
           quantileTDigest(0.5)(total_tokens) AS median_tokens
         FROM trace_summaries FINAL
         WHERE project_id = {projectId:UUID}
           AND total_tokens > 0
           AND started_at >= {from:DateTime64(3)} AND started_at <= {to:DateTime64(3)}
       )
       SELECT
         ts.service_name AS service_name,
         ifNull(ts.model, '') AS model_name,
         count() AS affected_traces,
         avg(ts.total_tokens) AS avg_tokens,
         max(ts.total_tokens) AS max_tokens,
         any(stats.median_tokens) AS median_tokens,
         min(ts.started_at) AS first_seen,
         max(ts.started_at) AS last_seen,
         groupArray(5)(toString(ts.trace_id)) AS sample_trace_ids
       FROM trace_summaries AS ts FINAL
       CROSS JOIN stats
       WHERE ts.project_id = {projectId:UUID}
         AND ts.started_at >= {from:DateTime64(3)} AND ts.started_at <= {to:DateTime64(3)}
         AND stats.total_cnt >= 5
         AND ts.total_tokens >= greatest(stats.median_tokens * 2.5, 4000)
       GROUP BY ts.service_name, model_name
       HAVING affected_traces >= 2
       ORDER BY max_tokens DESC, affected_traces DESC
       LIMIT 4`,
      params,
      signal,
    ),
    runQuery(
      client,
      `SELECT
         suite_name,
         metric_name,
         count() AS total_count,
         countIf(outcome = 'fail') AS failed_count,
         uniqExactIf(
           ifNull(toString(trace_id), ''),
           outcome = 'fail' AND trace_id IS NOT NULL AND toString(trace_id) != ''
         ) AS affected_traces,
         anyIf(service_name, service_name != '') AS service_name,
         anyIf(explanation, outcome = 'fail' AND explanation IS NOT NULL AND explanation != '') AS sample_explanation,
         minIf(timestamp, outcome = 'fail') AS first_seen,
         maxIf(timestamp, outcome = 'fail') AS last_seen,
         groupUniqArrayIf(5)(
           ifNull(toString(trace_id), ''),
           outcome = 'fail' AND trace_id IS NOT NULL AND toString(trace_id) != ''
         ) AS sample_trace_ids
       FROM evaluation_results FINAL
       WHERE project_id = {projectId:UUID}
         AND timestamp >= {from:DateTime64(3)} AND timestamp <= {to:DateTime64(3)}
       GROUP BY suite_name, metric_name
       HAVING failed_count >= 2 AND (failed_count / total_count) >= 0.15
       ORDER BY failed_count DESC
       LIMIT 5`,
      params,
      signal,
    ),
    queryProjectLastEventAt(client, projectId, now, signal),
  ]);

  const scannedTraces = num(totalsRows[0]?.traces);
  const scannedSpans = num(totalsRows[0]?.spans);

  const drafts: DraftInsight[] = [
    ...buildToolLoopInsights(loopRows, scannedTraces, range),
    ...buildSilentToolErrorInsights(silentErrorRows, scannedTraces, range),
    ...buildErrorClusterInsights(errorClusterRows, scannedTraces, range),
    ...buildLatencyRegressionInsights(latencyRows, scannedTraces, range),
    ...buildTokenSpikeInsights(tokenSpikeRows, scannedTraces, range),
    ...buildEvalRegressionInsights(evalRows, scannedTraces, range),
  ];

  drafts.sort((left, right) => {
    const severityDelta = SEVERITY_ORDER[left.severity] - SEVERITY_ORDER[right.severity];

    if (severityDelta !== 0) return severityDelta;

    if (right.affectedTraces !== left.affectedTraces) {
      return right.affectedTraces - left.affectedTraces;
    }

    return right.totalOccurrences - left.totalOccurrences;
  });

  const sampleLookup = await hydrateSampleTraces(client, projectId, drafts, signal);
  const items: InsightItem[] = drafts.map(({ sampleTraceIds, ...rest }) => ({
    ...rest,
    sampleTraces: sampleTraceIds.flatMap((traceId) => {
      const entry = sampleLookup.get(traceId);
      return entry === undefined ? [] : [entry];
    }),
  }));

  const uniqueSampleAffected = new Set<string>();
  let high = 0;
  let medium = 0;
  let low = 0;
  let maxAffected = 0;

  for (const item of items) {
    if (item.severity === "high") high += 1;
    else if (item.severity === "medium") medium += 1;
    else low += 1;

    if (item.affectedTraces > maxAffected) maxAffected = item.affectedTraces;

    for (const trace of item.sampleTraces) {
      uniqueSampleAffected.add(trace.traceId);
    }
  }

  return {
    range,
    scannedTraces,
    scannedSpans,
    summary: {
      total: items.length,
      high,
      medium,
      low,
      affectedTraces: Math.max(maxAffected, uniqueSampleAffected.size),
    },
    items,
    lastEventAt,
  };
}

function buildToolLoopInsights(
  rows: RawRow[],
  scannedTraces: number,
  range: ProjectInsights["range"],
): DraftInsight[] {
  return rows.map((row) => {
    const serviceName = nonEmpty(row.service_name);
    const rawToolName = String(row.tool_name ?? "tool");
    const toolName = cleanToolName(rawToolName);
    const affectedTraces = num(row.affected_traces);
    const totalCalls = num(row.total_calls);
    const maxCalls = num(row.max_calls);
    const avgCalls = affectedTraces > 0 ? totalCalls / affectedTraces : maxCalls;
    const share = shareOf(affectedTraces, scannedTraces);
    const severity: InsightSeverity =
      maxCalls >= 5 || affectedTraces >= 3 || share >= 0.05 ? "high" : "medium";

    return {
      id: insightId("tool_loop", [serviceName ?? "unknown", rawToolName]),
      category: "tool_loop",
      severity,
      title: `Agent stuck in ${toolName} tool-call loop`,
      summary: `${affectedTraces} ${plural(affectedTraces, "trace")} invoked ${toolName} up to ${maxCalls} times in a single run (avg ${avgCalls.toFixed(1)} calls/trace).`,
      recommendation:
        "Add a loop guard or max-retry cap on this tool, and return explicit terminal guidance when results repeat or come back empty.",
      affectedTraces,
      totalOccurrences: totalCalls,
      trafficShare: share,
      metricLabel: `up to ${maxCalls} calls/trace`,
      serviceName,
      toolName,
      model: null,
      suiteName: null,
      firstSeenAt: isoOrFallback(row.first_seen, range.from),
      lastSeenAt: isoOrFallback(row.last_seen, range.to),
      sampleTraceIds: stringList(row.sample_trace_ids),
    };
  });
}

function buildSilentToolErrorInsights(
  rows: RawRow[],
  scannedTraces: number,
  range: ProjectInsights["range"],
): DraftInsight[] {
  return rows.map((row) => {
    const serviceName = nonEmpty(row.service_name);
    const rawToolName = String(row.tool_name ?? "tool");
    const toolName = cleanToolName(rawToolName);
    const affectedTraces = num(row.affected_traces);
    const totalErrors = num(row.total_errors);
    const sampleMessage = nonEmpty(row.sample_message);
    const share = shareOf(affectedTraces, scannedTraces);
    const severity: InsightSeverity = affectedTraces >= 3 || share >= 0.05 ? "high" : "medium";
    const messageNote = sampleMessage ? ` Sample error: "${truncate(sampleMessage, 110)}".` : "";

    return {
      id: insightId("silent_tool_error", [serviceName ?? "unknown", rawToolName]),
      category: "silent_tool_error",
      severity,
      title: `Silent ${toolName} tool error masked by ok trace`,
      summary: `${affectedTraces} ${plural(affectedTraces, "trace")} completed with status ok even though ${toolName} failed (${totalErrors} failed ${plural(totalErrors, "call")}).${messageNote}`,
      recommendation:
        "Propagate critical tool failures to the root run status or attach fallback verification so degraded answers are not silently treated as healthy.",
      affectedTraces,
      totalOccurrences: totalErrors,
      trafficShare: share,
      metricLabel: `${totalErrors} masked ${plural(totalErrors, "error")}`,
      serviceName,
      toolName,
      model: null,
      suiteName: null,
      firstSeenAt: isoOrFallback(row.first_seen, range.from),
      lastSeenAt: isoOrFallback(row.last_seen, range.to),
      sampleTraceIds: stringList(row.sample_trace_ids),
    };
  });
}

function buildErrorClusterInsights(
  rows: RawRow[],
  scannedTraces: number,
  range: ProjectInsights["range"],
): DraftInsight[] {
  return rows.map((row) => {
    const serviceName = nonEmpty(row.service_name);
    const spanName = String(row.span_name ?? "span");
    const errorMessage = String(row.error_message ?? "Unhandled span error");
    const observationKind = String(row.observation_kind ?? "");
    const model = nonEmpty(row.model);
    const toolName = observationKind === "tool" ? cleanToolName(spanName) : null;
    const affectedTraces = num(row.affected_traces);
    const totalErrors = num(row.total_errors);
    const share = shareOf(affectedTraces, scannedTraces);
    const severity = severityFromVolume(affectedTraces, share);

    return {
      id: insightId("error_cluster", [serviceName ?? "unknown", spanName, errorMessage]),
      category: "error_cluster",
      severity,
      title: `${truncate(errorMessage, 72)} in ${cleanToolName(spanName)}`,
      summary: `${affectedTraces} failed ${plural(affectedTraces, "trace")} (${formatShare(share)} of traffic) hit "${truncate(errorMessage, 110)}" inside ${serviceName ?? "unknown service"}.`,
      recommendation:
        "Inspect the failing span inputs and add retry backoff, input validation, or a regression test case covering this failure signature.",
      affectedTraces,
      totalOccurrences: totalErrors,
      trafficShare: share,
      metricLabel: `${formatShare(share)} of traces`,
      serviceName,
      toolName,
      model,
      suiteName: null,
      firstSeenAt: isoOrFallback(row.first_seen, range.from),
      lastSeenAt: isoOrFallback(row.last_seen, range.to),
      sampleTraceIds: stringList(row.sample_trace_ids),
    };
  });
}

function buildLatencyRegressionInsights(
  rows: RawRow[],
  scannedTraces: number,
  range: ProjectInsights["range"],
): DraftInsight[] {
  return rows.map((row) => {
    const serviceName = nonEmpty(row.service_name) ?? "unknown";
    const affectedTraces = num(row.current_traces);
    const currentP95 = num(row.current_p95);
    const previousP95 = num(row.previous_p95);
    const pctIncrease =
      previousP95 > 0 ? Math.round(((currentP95 - previousP95) / previousP95) * 100) : 0;
    const share = shareOf(affectedTraces, scannedTraces);
    const severity: InsightSeverity = pctIncrease >= 75 || currentP95 >= 10_000 ? "high" : "medium";

    return {
      id: insightId("latency_regression", [serviceName]),
      category: "latency_regression",
      severity,
      title: `P95 latency regression in ${serviceName}`,
      summary: `P95 trace duration climbed from ${formatMs(previousP95)} to ${formatMs(currentP95)} (+${pctIncrease}%) across ${affectedTraces} traces compared to the prior ${range.preset} window.`,
      recommendation:
        "Compare recent trace timelines against the prior window to isolate whether the slowdown comes from model generation, retriever latency, or extra tool hops.",
      affectedTraces,
      totalOccurrences: affectedTraces,
      trafficShare: share,
      metricLabel: `+${pctIncrease}% P95 (${formatMs(currentP95)})`,
      serviceName,
      toolName: null,
      model: null,
      suiteName: null,
      firstSeenAt: isoOrFallback(row.first_seen, range.from),
      lastSeenAt: isoOrFallback(row.last_seen, range.to),
      sampleTraceIds: stringList(row.sample_trace_ids),
    };
  });
}

function buildTokenSpikeInsights(
  rows: RawRow[],
  scannedTraces: number,
  range: ProjectInsights["range"],
): DraftInsight[] {
  return rows.map((row) => {
    const serviceName = nonEmpty(row.service_name);
    const model = nonEmpty(row.model_name ?? row.model);
    const affectedTraces = num(row.affected_traces);
    const avgTokens = Math.round(num(row.avg_tokens));
    const maxTokens = Math.round(num(row.max_tokens));
    const medianTokens = Math.max(1, Math.round(num(row.median_tokens)));
    const multiplier = (maxTokens / medianTokens).toFixed(1);
    const share = shareOf(affectedTraces, scannedTraces);
    const target = model ?? serviceName ?? "agent";

    return {
      id: insightId("token_spike", [serviceName ?? "unknown", model ?? "any"]),
      category: "token_spike",
      severity: maxTokens >= 20_000 || affectedTraces >= 5 ? "high" : "medium",
      title: `Runaway token usage in ${target}`,
      summary: `${affectedTraces} ${plural(affectedTraces, "trace")} exceeded 2.5x the project median (${medianTokens.toLocaleString("en-US")} tok), averaging ${avgTokens.toLocaleString("en-US")} tokens (peak ${maxTokens.toLocaleString("en-US")}, ${multiplier}x).`,
      recommendation:
        "Check for unbounded tool outputs, unpruned conversation history, or duplicate retrieved context stuffed into the prompt.",
      affectedTraces,
      totalOccurrences: affectedTraces,
      trafficShare: share,
      metricLabel: `${maxTokens.toLocaleString("en-US")} peak tok`,
      serviceName,
      toolName: null,
      model,
      suiteName: null,
      firstSeenAt: isoOrFallback(row.first_seen, range.from),
      lastSeenAt: isoOrFallback(row.last_seen, range.to),
      sampleTraceIds: stringList(row.sample_trace_ids),
    };
  });
}

function buildEvalRegressionInsights(
  rows: RawRow[],
  scannedTraces: number,
  range: ProjectInsights["range"],
): DraftInsight[] {
  return rows.map((row) => {
    const suiteName = String(row.suite_name ?? "eval");
    const metricName = String(row.metric_name ?? "metric");
    const serviceName = nonEmpty(row.service_name);
    const totalCount = Math.max(1, num(row.total_count));
    const failedCount = num(row.failed_count);
    const affectedTraces = num(row.affected_traces);
    const failRate = failedCount / totalCount;
    const explanation = nonEmpty(row.sample_explanation);
    const explanationNote = explanation ? ` Typical reason: "${truncate(explanation, 110)}".` : "";

    return {
      id: insightId("eval_regression", [suiteName, metricName]),
      category: "eval_regression",
      severity: failRate >= 0.35 || failedCount >= 5 ? "high" : "medium",
      title: `Recurring ${metricName} failures in ${suiteName}`,
      summary: `${failedCount} of ${totalCount} evaluations (${Math.round(failRate * 100)}%) failed for ${metricName}.${explanationNote}`,
      recommendation:
        "Review the failing evaluation cases, promote them to a managed regression dataset, and gate future prompt releases on this metric.",
      affectedTraces,
      totalOccurrences: failedCount,
      trafficShare: shareOf(affectedTraces, scannedTraces),
      metricLabel: `${Math.round(failRate * 100)}% fail rate`,
      serviceName,
      toolName: null,
      model: null,
      suiteName,
      firstSeenAt: isoOrFallback(row.first_seen, range.from),
      lastSeenAt: isoOrFallback(row.last_seen, range.to),
      sampleTraceIds: stringList(row.sample_trace_ids),
    };
  });
}

async function hydrateSampleTraces(
  client: ClickHouseClient,
  projectId: string,
  drafts: DraftInsight[],
  signal?: AbortSignal,
): Promise<Map<string, InsightSampleTrace>> {
  const uniqueIds = [...new Set(drafts.flatMap((item) => item.sampleTraceIds))].filter(
    (id) => id.length > 0,
  );

  if (uniqueIds.length === 0) return new Map();

  const rows = await runQuery(
    client,
    `SELECT
       toString(trace_id) AS trace_id,
       name,
       service_name,
       started_at,
       duration_ms,
       status
     FROM trace_summaries FINAL
     WHERE project_id = {projectId:UUID}
       AND trace_id IN {traceIds:Array(String)}
     ORDER BY started_at DESC
     LIMIT {limit:UInt32}`,
    { projectId, traceIds: uniqueIds, limit: uniqueIds.length },
    signal,
  );

  const map = new Map<string, InsightSampleTrace>();
  for (const row of rows) {
    const traceId = String(row.trace_id ?? "");

    if (traceId === "") continue;

    map.set(traceId, {
      traceId,
      name: String(row.name ?? traceId),
      serviceName: String(row.service_name ?? "unknown"),
      startedAt: isoOrFallback(row.started_at, new Date().toISOString()),
      durationMs: num(row.duration_ms),
      status: String(row.status ?? "ok"),
    });
  }
  return map;
}

async function runQuery(
  client: ClickHouseClient,
  query: string,
  queryParams: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<RawRow[]> {
  const result = await client.query({
    query,
    query_params: queryParams,
    format: "JSONEachRow",
    ...readCancellation(signal),
  });
  return result.json<RawRow>();
}

function insightId(category: string, parts: string[]): string {
  const digest = createHash("sha256").update(parts.join("\u0000")).digest("hex").slice(0, 12);
  return `${category}:${digest}`;
}

function num(value: unknown): number {
  return numeric(typeof value === "string" || typeof value === "number" ? value : null);
}

function severityFromVolume(affectedTraces: number, share: number): InsightSeverity {
  if (affectedTraces >= 5 || share >= 0.1) return "high";

  if (affectedTraces >= 3 || share >= 0.04) return "medium";

  return "low";
}

function shareOf(part: number, total: number): number {
  if (total <= 0) return 0;

  return Math.min(1, part / total);
}

function formatShare(share: number): string {
  const pct = share * 100;

  if (pct < 1) return `${pct.toFixed(1)}%`;

  return `${Math.round(pct)}%`;
}

function formatMs(ms: number): string {
  if (ms >= 1_000) return `${(ms / 1_000).toFixed(1)}s`;

  return `${Math.round(ms)}ms`;
}

function cleanToolName(name: string): string {
  return name.replace(/^tool[.\s]+/u, "").trim() || name;
}

function nonEmpty(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item) => {
    const text = String(item ?? "");
    return text.length > 0 ? [text] : [];
  });
}

function isoOrFallback(value: unknown, fallback: string): string {
  if (typeof value !== "string" || value.trim() === "") return fallback;

  const parsed = new Date(ensureIso(value));
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : fallback;
}

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;

  return `${value.slice(0, maxLength - 1)}…`;
}

function plural(count: number, singular: string): string {
  return count === 1 ? singular : `${singular}s`;
}
