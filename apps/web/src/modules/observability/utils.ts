import type {
  AlertRuleKind,
  EvaluationOutcome,
  EvaluationRunSortField,
  EvaluationSortField,
  EvaluationSource,
  MetricsRangePreset,
  ObservationKind,
  RunSortField,
  SessionSortField,
  SessionStatus,
  SpanStatus,
  TraceSortField,
  TraceStatus,
  UserSortField,
} from "@lens/contracts";
import { customRange, parseCustomRange } from "./utils/custom-range";

function unionValues<T extends string>(values: Record<T, true>): readonly T[] {
  return Object.keys(values) as T[];
}

const alertRuleKinds = unionValues<AlertRuleKind>({
  trace_error_rate: true,
  trace_p95_latency_ms: true,
  tool_error_rate: true,
  failed_human_review: true,
  failed_quality_gate: true,
});
const evaluationOutcomes = unionValues<EvaluationOutcome>({
  pass: true,
  fail: true,
  invalid: true,
  unknown: true,
});
const evaluationRunSortFields = unionValues<EvaluationRunSortField>({
  startedAt: true,
  suiteName: true,
  status: true,
  release: true,
  environment: true,
  evaluatedCases: true,
  results: true,
  passRate: true,
  durationMs: true,
  p95LatencyMs: true,
  averageTotalTokens: true,
  traceCoverage: true,
});
const evaluationSortFields = unionValues<EvaluationSortField>({
  timestamp: true,
  suiteName: true,
  caseId: true,
  metricName: true,
  outcome: true,
  numericValue: true,
  environment: true,
  release: true,
});
const evaluationSources = unionValues<EvaluationSource>({
  telemetry: true,
  human: true,
  end_user: true,
});
const metricsRangePresets = unionValues<MetricsRangePreset>({
  "24h": true,
  "7d": true,
  "30d": true,
});
const observationKinds = unionValues<ObservationKind>({
  span: true,
  generation: true,
  event: true,
  embedding: true,
  agent: true,
  tool: true,
  chain: true,
  retriever: true,
  evaluator: true,
  guardrail: true,
});
const runSortFields = unionValues<RunSortField>({
  startedAt: true,
  endedAt: true,
  name: true,
  observationKind: true,
  status: true,
  durationMs: true,
  serviceName: true,
  model: true,
  environment: true,
  release: true,
  version: true,
  serviceVersion: true,
  userId: true,
  sessionId: true,
  traceId: true,
  inputTokens: true,
  outputTokens: true,
  totalTokens: true,
  inputCost: true,
  outputCost: true,
  totalCost: true,
});
const sessionSortFields = unionValues<SessionSortField>({
  startedAt: true,
  endedAt: true,
  sessionId: true,
  userId: true,
  status: true,
  durationMs: true,
  traceCount: true,
  errorCount: true,
  spanCount: true,
  totalTokens: true,
  totalCost: true,
  lastSeenAt: true,
});
const spanStatuses = unionValues<SpanStatus>({
  unset: true,
  ok: true,
  error: true,
});
const traceSortFields = unionValues<TraceSortField>({
  startedAt: true,
  endedAt: true,
  name: true,
  traceId: true,
  serviceName: true,
  status: true,
  durationMs: true,
  spanCount: true,
  generationCount: true,
  toolCount: true,
  userId: true,
  sessionId: true,
  model: true,
  environment: true,
  release: true,
  version: true,
  serviceVersion: true,
  inputTokens: true,
  outputTokens: true,
  totalTokens: true,
  inputCost: true,
  outputCost: true,
  totalCost: true,
});
const userSortFields = unionValues<UserSortField>({
  userId: true,
  firstSeenAt: true,
  lastSeenAt: true,
  traceCount: true,
  sessionCount: true,
  errorCount: true,
  errorRate: true,
  totalTokens: true,
  totalCost: true,
});
import {
  type AlertsSearch,
  defaultEvaluationResultColumns,
  defaultEvaluationRunColumns,
  defaultRunColumns,
  defaultSessionColumns,
  defaultTraceColumns,
  defaultUserColumns,
  type EvaluationCompareSearch,
  type EvaluationDatasetsSearch,
  type EvaluationResultColumnId,
  type EvaluationResultsSearch,
  type EvaluationRunColumnId,
  type EvaluationRunDetailSearch,
  type EvaluationRunsSearch,
  evaluationResultColumnIds,
  evaluationRunColumnIds,
  type LegacyEvaluationsSearch,
  type ManagedDatasetDetailSearch,
  type ObservedDatasetDetailSearch,
  type OverviewSearch,
  type PromptsSearch,
  type RefreshInterval,
  type ResolvedEvaluationResultsSearch,
  type ResolvedEvaluationRunsSearch,
  type ResolvedRunsSearch,
  type ResolvedSessionsSearch,
  type ResolvedTracesSearch,
  type RunColumnId,
  type RunsSearch,
  runColumnIds,
  type SessionColumnId,
  type SessionsSearch,
  sessionColumnIds,
  type TimeRange,
  type TraceColumnId,
  type TraceCompareSearch,
  type TraceDetailSearch,
  type TracesSearch,
  traceColumnIds,
  type UserColumnId,
  type UserDetailSearch,
  type UserRange,
  type UsersSearch,
  userColumnIds,
} from "./types";

function parseAlertsTab(value: unknown): AlertsSearch["tab"] {
  if (value === "rules") return "rules";

  if (value === "channels") return "channels";

  return "incidents";
}

export function validateAlertsSearch(search: Record<string, unknown>): AlertsSearch {
  const kind = optionalSearchValue(search.kind);
  return {
    tab: parseAlertsTab(search.tab),
    status: search.status === "resolved" ? "resolved" : "active",
    kind: alertRuleKinds.includes(kind as AlertRuleKind) ? (kind as AlertRuleKind) : undefined,
    page: positiveInteger(search.page, 1),
  };
}

export function validateEvaluationRunDetailSearch(
  search: Record<string, unknown>,
): EvaluationRunDetailSearch {
  const page = positiveInteger(search.page, 1);
  return { case: optionalSearchValue(search.case), page: page <= 1_000_000 ? page : 1 };
}

export function validateEvaluationDatasetsSearch(
  search: Record<string, unknown>,
): EvaluationDatasetsSearch {
  const tab = optionalSearchValue(search.tab);
  return {
    tab: tab === "observed" ? "observed" : "managed",
    search: optionalSearchValue(search.search),
    page: positiveInteger(search.page, 1),
  };
}

export function validateObservedDatasetDetailSearch(
  search: Record<string, unknown>,
): ObservedDatasetDetailSearch {
  return { version: optionalSearchValue(search.version) };
}

export function validateManagedDatasetDetailSearch(
  search: Record<string, unknown>,
): ManagedDatasetDetailSearch {
  return { version: optionalSearchValue(search.version) };
}

export function validatePromptsSearch(search: Record<string, unknown>): PromptsSearch {
  return {
    prompt: optionalSearchValue(search.prompt),
    archived: search.archived === true || search.archived === "true",
    search: optionalSearchValue(search.search),
  };
}

export function validateEvaluationsSearch(
  search: Record<string, unknown>,
): LegacyEvaluationsSearch {
  const rawOutcome = optionalSearchValue(search.outcome);
  const rawView = optionalSearchValue(search.view);
  const rawStatus = optionalSearchValue(search.status);
  return {
    view: rawView === "compare" || rawView === "results" || rawView === "gates" ? rawView : "runs",
    runId: optionalSearchValue(search.runId),
    candidateRunId: optionalSearchValue(search.candidateRunId),
    baselineRunId: optionalSearchValue(search.baselineRunId),
    gateId: optionalSearchValue(search.gateId),
    status:
      rawStatus === "running" || rawStatus === "completed" || rawStatus === "failed"
        ? rawStatus
        : undefined,
    range: parseMetricsRange(search.range),
    suite: optionalSearchValue(search.suite),
    metric: optionalSearchValue(search.metric),
    outcome: evaluationOutcomes.includes(rawOutcome as EvaluationOutcome)
      ? (rawOutcome as EvaluationOutcome)
      : undefined,
    environment: optionalSearchValue(search.environment),
    release: optionalSearchValue(search.release),
    search: optionalSearchValue(search.search),
    sort: evaluationSortFields.includes(search.sort as EvaluationSortField)
      ? (search.sort as EvaluationSortField)
      : "timestamp",
    order: search.order === "asc" ? "asc" : "desc",
    page: positiveInteger(search.page, 1),
    pageSize: search.pageSize === 25 || search.pageSize === 100 ? search.pageSize : 50,
  };
}

export function validateEvaluationRunsSearch(
  search: Record<string, unknown>,
): EvaluationRunsSearch {
  return {
    range: parseMetricsRange(search.range),
    ...parseCustomRange(search),
    statuses: searchValues(search.statuses ?? search.status).filter(
      (value): value is "running" | "completed" | "failed" =>
        value === "running" || value === "completed" || value === "failed",
    ),
    suites: searchValues(search.suites ?? search.suite),
    environments: searchValues(search.environments ?? search.environment),
    releases: searchValues(search.releases ?? search.release),
    search: optionalSearchValue(search.search),
    sort: evaluationRunSortFields.includes(search.sort as EvaluationRunSortField)
      ? (search.sort as EvaluationRunSortField)
      : "startedAt",
    order: search.order === "asc" ? "asc" : "desc",
    page: positiveInteger(search.page, 1),
    pageSize: search.pageSize === 25 || search.pageSize === 100 ? search.pageSize : 50,
    columns: validEvaluationRunColumns(search.columns),
  };
}

export function validateEvaluationResultsSearch(
  search: Record<string, unknown>,
): EvaluationResultsSearch {
  return {
    range: parseMetricsRange(search.range),
    ...parseCustomRange(search),
    suites: searchValues(search.suites ?? search.suite),
    metrics: searchValues(search.metrics ?? search.metric),
    outcomes: searchValues(search.outcomes ?? search.outcome).filter((value) =>
      evaluationOutcomes.includes(value as EvaluationOutcome),
    ) as EvaluationOutcome[],
    sources: searchValues(search.sources ?? search.source).filter((value) =>
      evaluationSources.includes(value as EvaluationSource),
    ) as EvaluationSource[],
    environments: searchValues(search.environments ?? search.environment),
    releases: searchValues(search.releases ?? search.release),
    search: optionalSearchValue(search.search),
    sort: evaluationSortFields.includes(search.sort as EvaluationSortField)
      ? (search.sort as EvaluationSortField)
      : "timestamp",
    order: search.order === "asc" ? "asc" : "desc",
    page: positiveInteger(search.page, 1),
    pageSize: search.pageSize === 25 || search.pageSize === 100 ? search.pageSize : 50,
    columns: validEvaluationResultColumns(search.columns),
  };
}

export function validateEvaluationCompareSearch(
  search: Record<string, unknown>,
): EvaluationCompareSearch {
  return {
    candidateRunId: optionalSearchValue(search.candidateRunId),
    baselineRunId: optionalSearchValue(search.baselineRunId),
    gateId: optionalSearchValue(search.gateId),
  };
}

export function validateOverviewSearch(search: Record<string, unknown>): OverviewSearch {
  return { range: parseMetricsRange(search.range) };
}

export function validateTraceDetailSearch(search: Record<string, unknown>): TraceDetailSearch {
  return {
    view:
      search.view === "trajectory" ||
      search.view === "tree" ||
      search.view === "timeline" ||
      search.view === "graph"
        ? search.view
        : undefined,
    span: optionalSearchValue(search.span),
  };
}

export function validateRunsSearch(search: Record<string, unknown>): RunsSearch {
  return {
    range: parseMetricsRange(search.range),
    ...parseCustomRange(search),
    observationKinds: searchValues(search.observationKinds ?? search.observationKind).filter(
      (value): value is ObservationKind => observationKinds.includes(value as ObservationKind),
    ),
    statuses: searchValues(search.statuses ?? search.status).filter((value): value is SpanStatus =>
      spanStatuses.includes(value as SpanStatus),
    ),
    services: searchValues(search.services ?? search.service),
    names: searchValues(search.names ?? search.name),
    models: searchValues(search.models ?? search.model),
    environments: searchValues(search.environments ?? search.environment),
    releases: searchValues(search.releases ?? search.release),
    versions: searchValues(search.versions ?? search.version),
    serviceVersions: searchValues(search.serviceVersions ?? search.serviceVersion),
    tags: searchValues(search.tags ?? search.tag),
    userId: optionalSearchValue(search.userId),
    sessionId: optionalSearchValue(search.sessionId),
    traceId: optionalSearchValue(search.traceId),
    search: optionalSearchValue(search.search),
    minDurationMs: optionalNonNegativeNumber(search.minDurationMs),
    maxDurationMs: optionalNonNegativeNumber(search.maxDurationMs),
    minTotalTokens: optionalNonNegativeNumber(search.minTotalTokens),
    maxTotalTokens: optionalNonNegativeNumber(search.maxTotalTokens),
    minTotalCost: optionalNonNegativeNumber(search.minTotalCost),
    maxTotalCost: optionalNonNegativeNumber(search.maxTotalCost),
    sort: runSortFields.includes(search.sort as RunSortField)
      ? (search.sort as RunSortField)
      : "startedAt",
    order: search.order === "asc" ? "asc" : "desc",
    page: positiveInteger(search.page, 1),
    pageSize: search.pageSize === 25 || search.pageSize === 100 ? search.pageSize : 50,
    columns: validRunColumns(search.columns),
  };
}

export function validateTraceCompareSearch(search: Record<string, unknown>): TraceCompareSearch {
  return { traceIds: searchValues(search.traceIds).slice(0, 4) };
}

export function validateSessionsSearch(search: Record<string, unknown>): SessionsSearch {
  return {
    range: parseMetricsRange(search.range),
    ...parseCustomRange(search),
    statuses: searchValues(search.statuses ?? search.status).filter(
      (value): value is SessionStatus =>
        value === "running" || value === "success" || value === "error",
    ),
    users: searchValues(search.users ?? search.user),
    services: searchValues(search.services ?? search.service),
    models: searchValues(search.models ?? search.model),
    environments: searchValues(search.environments ?? search.environment),
    tags: searchValues(search.tags ?? search.tag),
    search: optionalSearchValue(search.search),
    minDurationMs: optionalNonNegativeNumber(search.minDurationMs),
    maxDurationMs: optionalNonNegativeNumber(search.maxDurationMs),
    minTotalTokens: optionalNonNegativeNumber(search.minTotalTokens),
    maxTotalTokens: optionalNonNegativeNumber(search.maxTotalTokens),
    minTotalCost: optionalNonNegativeNumber(search.minTotalCost),
    maxTotalCost: optionalNonNegativeNumber(search.maxTotalCost),
    sort: sessionSortFields.includes(search.sort as SessionSortField)
      ? (search.sort as SessionSortField)
      : "startedAt",
    order: search.order === "asc" ? "asc" : "desc",
    page: positiveInteger(search.page, 1),
    pageSize: search.pageSize === 25 || search.pageSize === 100 ? search.pageSize : 50,
    columns: validSessionColumns(search.columns),
  };
}

export function validateTracesSearch(search: Record<string, unknown>): TracesSearch {
  const review = optionalSearchValue(search.review);
  return {
    range: parseMetricsRange(search.range),
    ...parseCustomRange(search),
    review: review === "unreviewed" || review === "pass" || review === "fail" ? review : undefined,
    statuses: searchValues(search.statuses ?? search.status).filter(
      (value): value is TraceStatus =>
        value === "running" || value === "ok" || value === "error" || value === "unset",
    ),
    services: searchValues(search.services ?? search.service),
    names: searchValues(search.names),
    models: searchValues(search.models ?? search.model),
    environments: searchValues(search.environments),
    releases: searchValues(search.releases),
    versions: searchValues(search.versions),
    serviceVersions: searchValues(search.serviceVersions),
    tags: searchValues(search.tags),
    userId: optionalSearchValue(search.userId),
    sessionId: optionalSearchValue(search.sessionId),
    traceId: optionalSearchValue(search.traceId),
    search: optionalSearchValue(search.search),
    minDurationMs: optionalNonNegativeNumber(search.minDurationMs),
    maxDurationMs: optionalNonNegativeNumber(search.maxDurationMs),
    minTotalTokens: optionalNonNegativeNumber(search.minTotalTokens),
    maxTotalTokens: optionalNonNegativeNumber(search.maxTotalTokens),
    minTotalCost: optionalNonNegativeNumber(search.minTotalCost),
    maxTotalCost: optionalNonNegativeNumber(search.maxTotalCost),
    sort: isTraceSortField(search.sort) ? search.sort : "startedAt",
    order: search.order === "asc" ? "asc" : "desc",
    page: positiveInteger(search.page, 1),
    pageSize: search.pageSize === 25 || search.pageSize === 100 ? search.pageSize : 50,
    columns: validTraceColumns(search.columns),
  };
}

function presetHours(range: MetricsRangePreset): number {
  if (range === "24h") return 24;

  if (range === "7d") return 24 * 7;

  return 24 * 30;
}

export function timeRangeForPreset(range: MetricsRangePreset) {
  const now = Date.now();
  const hours = presetHours(range);
  return {
    from: new Date(now - hours * 3_600_000).toISOString(),
    to: new Date(now).toISOString(),
  };
}

export function requestTimeRange(value: TimeRange) {
  return customRange(value) ?? timeRangeForPreset(value.range);
}

export function timeRangeForUserRange(range: UserRange) {
  return range === "all" ? {} : timeRangeForPreset(range);
}

export function validateUsersSearch(search: Record<string, unknown>): UsersSearch {
  return {
    range: parseUserRange(search.range),
    search: optionalSearchValue(search.search),
    sort: userSortFields.includes(search.sort as UserSortField)
      ? (search.sort as UserSortField)
      : "lastSeenAt",
    order: search.order === "asc" ? "asc" : "desc",
    page: positiveInteger(search.page, 1),
    pageSize: search.pageSize === 25 || search.pageSize === 100 ? search.pageSize : 50,
    columns: validUserColumns(search.columns),
  };
}

export function validateUserDetailSearch(search: Record<string, unknown>): UserDetailSearch {
  const tab = search.tab === "sessions" ? "sessions" : "traces";
  let sort: TraceSortField | SessionSortField;

  if (tab === "traces") {
    sort = traceSortFields.includes(search.sort as TraceSortField)
      ? (search.sort as TraceSortField)
      : "startedAt";
  } else {
    sort = sessionSortFields.includes(search.sort as SessionSortField)
      ? (search.sort as SessionSortField)
      : "startedAt";
  }

  return {
    range: parseUserRange(search.range),
    tab,
    page: positiveInteger(search.page, 1),
    pageSize: search.pageSize === 25 || search.pageSize === 100 ? search.pageSize : 50,
    sort,
    order: search.order === "asc" ? "asc" : "desc",
  };
}

export function runActiveFilterCount(filters: ResolvedRunsSearch): number {
  const facets = [
    filters.observationKinds,
    filters.statuses,
    filters.services,
    filters.names,
    filters.models,
    filters.environments,
    filters.releases,
    filters.versions,
    filters.serviceVersions,
    filters.tags,
  ];
  return (
    facets.filter((values) => (values?.length ?? 0) > 0).length +
    [
      filters.userId,
      filters.sessionId,
      filters.traceId,
      filters.search,
      filters.minDurationMs,
      filters.maxDurationMs,
      filters.minTotalTokens,
      filters.maxTotalTokens,
      filters.minTotalCost,
      filters.maxTotalCost,
    ].filter((value) => value !== undefined).length
  );
}

export function traceActiveFilterCount(filters: ResolvedTracesSearch): number {
  const facets = [
    filters.statuses,
    filters.services,
    filters.names,
    filters.models,
    filters.environments,
    filters.releases,
    filters.versions,
    filters.serviceVersions,
    filters.tags,
  ];
  return (
    facets.filter((values) => (values?.length ?? 0) > 0).length +
    [
      filters.userId,
      filters.sessionId,
      filters.traceId,
      filters.review,
      filters.search,
      filters.minDurationMs,
      filters.maxDurationMs,
      filters.minTotalTokens,
      filters.maxTotalTokens,
      filters.minTotalCost,
      filters.maxTotalCost,
    ].filter((value) => value !== undefined).length
  );
}

export function sessionActiveFilterCount(filters: ResolvedSessionsSearch): number {
  return (
    [
      filters.statuses,
      filters.users,
      filters.services,
      filters.models,
      filters.environments,
      filters.tags,
    ].filter((values) => (values?.length ?? 0) > 0).length +
    [
      filters.search,
      filters.minDurationMs,
      filters.maxDurationMs,
      filters.minTotalTokens,
      filters.maxTotalTokens,
      filters.minTotalCost,
      filters.maxTotalCost,
    ].filter((value) => value !== undefined).length
  );
}

export function evaluationRunActiveFilterCount(filters: ResolvedEvaluationRunsSearch): number {
  return (
    [filters.statuses, filters.suites, filters.environments, filters.releases].filter(
      (values) => (values?.length ?? 0) > 0,
    ).length + (filters.search === undefined ? 0 : 1)
  );
}

export function evaluationResultActiveFilterCount(
  filters: ResolvedEvaluationResultsSearch,
): number {
  return (
    [
      filters.suites,
      filters.metrics,
      filters.outcomes,
      filters.sources,
      filters.environments,
      filters.releases,
    ].filter((values) => (values?.length ?? 0) > 0).length + (filters.search === undefined ? 0 : 1)
  );
}

export function adaptiveRefreshInterval(range: MetricsRangePreset): RefreshInterval {
  return range === "24h" ? "5s" : "30s";
}

export function refreshMilliseconds(interval: RefreshInterval): number | false {
  return interval === "Off" ? false : Number.parseInt(interval, 10) * 1_000;
}

const directionArrows = {
  up: "↑",
  down: "↓",
  flat: "→",
} as const;

function deltaDirection(change: number): "up" | "down" | "flat" {
  if (change > 0) return "up";

  if (change < 0) return "down";

  return "flat";
}

export function comparisonDelta(current: number, previous: number, mode: "relative" | "points") {
  if (mode === "points") {
    const change = (current - previous) * 100;
    const direction = deltaDirection(change);
    const arrow = directionArrows[direction];
    return {
      direction,
      label: `${arrow} ${Math.abs(change).toFixed(1)} pp`,
      accessibleLabel: `${Math.abs(change).toFixed(1)} percentage points ${direction}`,
      hasPreviousPeriodComparison: true,
    } as const;
  }

  if (previous === 0 && current > 0) {
    return {
      direction: "up",
      label: "No prior baseline",
      accessibleLabel: "No prior baseline",
      hasPreviousPeriodComparison: false,
    } as const;
  }

  const change = previous === 0 ? 0 : (current - previous) / Math.abs(previous);
  const direction = deltaDirection(change);
  const arrow = directionArrows[direction];
  return {
    direction,
    label: `${arrow} ${Math.abs(change * 100).toFixed(1)}%`,
    accessibleLabel: `${Math.abs(change * 100).toFixed(1)} percent ${direction}`,
    hasPreviousPeriodComparison: true,
  } as const;
}

function parseMetricsRange(value: unknown): MetricsRangePreset {
  return metricsRangePresets.includes(value as MetricsRangePreset)
    ? (value as MetricsRangePreset)
    : "24h";
}

function parseUserRange(value: unknown): UserRange {
  if (value === "all") return "all";

  if (metricsRangePresets.includes(value as MetricsRangePreset)) {
    return value as MetricsRangePreset;
  }

  return "all";
}

function optionalSearchValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function searchValues(value: unknown): string[] {
  let values: unknown[] = [];

  if (Array.isArray(value)) values = value;
  else if (typeof value === "string") values = [value];

  const result = new Set<string>();
  for (const item of values) {
    if (typeof item !== "string") continue;

    const trimmed = item.trim();

    if (trimmed) result.add(trimmed);
  }
  return Array.from(result).slice(0, 50);
}

function parseNumberInput(value: unknown): number {
  if (typeof value === "number") return value;

  if (typeof value === "string") return Number(value);

  return Number.NaN;
}

function optionalNonNegativeNumber(value: unknown): number | undefined {
  const parsed = parseNumberInput(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function positiveInteger(value: unknown, fallback: number): number {
  const parsed = parseNumberInput(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function isTraceSortField(value: unknown): value is TraceSortField {
  return traceSortFields.includes(value as TraceSortField);
}

function validRunColumns(value: unknown): RunColumnId[] {
  const selected = new Set(searchValues(value));

  if (selected.size === 0) return defaultRunColumns;

  selected.add("name");
  return runColumnIds.filter((column) => selected.has(column));
}

function validTraceColumns(value: unknown): TraceColumnId[] {
  const selected = new Set(searchValues(value));

  if (selected.size === 0) return defaultTraceColumns;

  selected.add("trace");
  return traceColumnIds.filter((column) => selected.has(column));
}

function validSessionColumns(value: unknown): SessionColumnId[] {
  const selected = new Set(searchValues(value));

  if (selected.size === 0) return defaultSessionColumns;

  selected.add("session");
  return sessionColumnIds.filter((column) => selected.has(column));
}

function validEvaluationRunColumns(value: unknown): EvaluationRunColumnId[] {
  const selected = new Set(searchValues(value));

  if (selected.size === 0) return defaultEvaluationRunColumns;

  selected.add("suite");
  return evaluationRunColumnIds.filter((column) => selected.has(column));
}

function validEvaluationResultColumns(value: unknown): EvaluationResultColumnId[] {
  const selected = new Set(searchValues(value));

  if (selected.size === 0) return defaultEvaluationResultColumns;

  if (selected.delete("suiteCase")) {
    selected.add("suite");
    selected.add("case");
  }

  selected.add("suite");
  return evaluationResultColumnIds.filter((column) => selected.has(column));
}

function validUserColumns(value: unknown): UserColumnId[] {
  const selected = new Set(searchValues(value));

  if (selected.size === 0) return defaultUserColumns;

  selected.add("userId");
  return userColumnIds.filter((column) => selected.has(column));
}
