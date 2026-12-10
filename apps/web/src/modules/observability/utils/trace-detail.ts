import type {
  EvaluationResult,
  ManagedDatasetCaseInput,
  SpanDetail,
  TraceDetail,
  TraceSpanSummary,
} from "@lens/contracts";
import { readStoredValue, writeStoredValue } from "@lens/ui/hooks/use-stored-state";
import type { FlatSpanNode, SpanTreeNode, TraceSpanView } from "../types";

export type { FlatSpanNode, SpanTreeNode, TraceSpanView } from "../types";

type FormattedRow = {
  key: string;
  label: string;
  text: string;
  role?: string;
};

export const TRACE_LAYOUT_STORAGE_KEY = "trace-detail-layout";
/** Pre-namespace key from an earlier release; read once so existing layouts survive the move. */
const LEGACY_TRACE_LAYOUT_STORAGE_KEY = "lens-trace-detail-layout-v1";
export const NAVIGATION_PANEL_ID = "trace-navigation";
export const DETAIL_PANEL_ID = "trace-data";
export const TRACE_VIEW_STORAGE_KEY = "trace-view";
export const TIMELINE_WIDTH = 720;
export const MAX_TREE_VISUAL_DEPTH = 50;

export function buildSpanForest(spans: TraceSpanSummary[]): SpanTreeNode[] {
  const ordered = [...spans].sort(compareSpans);
  const unique = [...new Map(ordered.map((span) => [span.spanId, span])).values()];
  const nodes = new Map(
    unique.map((span) => [span.spanId, { span, children: [] } as SpanTreeNode]),
  );
  const parents = new Map<string, string | null>();
  for (const span of unique) {
    const parent = span.parentSpanId;
    parents.set(
      span.spanId,
      parent !== null && parent !== span.spanId && nodes.has(parent) ? parent : null,
    );
  }

  const settled = new Set<string>();
  for (const span of unique) {
    if (settled.has(span.spanId)) continue;
    const path: string[] = [];
    const positions = new Map<string, number>();
    let current: string | null = span.spanId;
    while (current !== null && !settled.has(current)) {
      const cycleStart = positions.get(current);
      if (cycleStart !== undefined) {
        parents.set(path[cycleStart] ?? current, null);
        break;
      }
      positions.set(current, path.length);
      path.push(current);
      current = parents.get(current) ?? null;
    }
    for (const id of path) settled.add(id);
  }

  const forest: SpanTreeNode[] = [];
  for (const span of unique) {
    const node = nodes.get(span.spanId);
    if (!node) continue;
    const parent = parents.get(span.spanId);
    const parentNode = parent ? nodes.get(parent) : undefined;
    if (parentNode) parentNode.children.push(node);
    else forest.push(node);
  }
  return forest;
}

export function buildTraceSpanForest(detail: TraceDetail): SpanTreeNode[] {
  const forest = buildSpanForest(detail.spans);
  if (
    detail.summary.status !== "running" ||
    forest.length === 0 ||
    detail.spans.some((span) => span.parentSpanId === null)
  ) {
    return forest;
  }

  const representative = forest[0]?.span;
  if (representative === undefined) return forest;
  const startedAtMs = Date.parse(detail.summary.startedAt);
  const endedAtMs = Date.parse(detail.summary.endedAt);
  const startTimeUnixNano = Number.isFinite(startedAtMs)
    ? String(BigInt(Math.trunc(startedAtMs)) * 1_000_000n)
    : representative.startTimeUnixNano;
  const endTimeUnixNano = Number.isFinite(endedAtMs)
    ? String(BigInt(Math.trunc(endedAtMs)) * 1_000_000n)
    : representative.endTimeUnixNano;

  return [
    {
      provisional: true,
      span: {
        ...representative,
        spanId: `lens-running-root:${detail.summary.traceId}`,
        parentSpanId: null,
        name: detail.summary.name,
        observationKind: "span",
        status: "unset",
        startTimeUnixNano,
        endTimeUnixNano,
        durationNano: String(
          BigInt(Math.max(0, Math.trunc(detail.summary.durationMs * 1_000_000))),
        ),
        serviceName: detail.summary.serviceName,
        model: detail.summary.model,
        totalTokens: detail.summary.totalTokens,
        totalCost: detail.summary.totalCost,
      },
      children: forest,
    },
  ];
}

export function traceReview(detail: TraceDetail): EvaluationResult | undefined {
  return detail.evaluations.find(
    (result) => result.source === "human" && result.metricName === "human-review",
  );
}

export function traceReviewDatasetCase(
  detail: TraceDetail,
  review: EvaluationResult,
  root: SpanDetail | undefined,
): ManagedDatasetCaseInput | undefined {
  if (!root || root.input === null) return undefined;
  return {
    id: detail.summary.traceId,
    input: root.input,
    ...(root.output === null ? {} : { expected: root.output }),
    metadata: {
      sourceTraceId: detail.summary.traceId,
      reviewOutcome: review.outcome,
      reviewExplanation: review.explanation,
      reviewerId: review.reviewer?.id ?? null,
      reviewerName: review.reviewer?.name ?? null,
      reviewedAt: review.ingestedAt,
    },
  };
}

export function flattenSpanForest(
  roots: SpanTreeNode[],
  collapsed: ReadonlySet<string> = new Set(),
): FlatSpanNode[] {
  const rows: FlatSpanNode[] = [];
  const stack = roots.toReversed().map((node, reversedIndex) => ({
    node,
    depth: 0,
    ancestorContinues: [] as boolean[],
    isLastSibling: reversedIndex === 0,
  }));
  while (stack.length > 0) {
    const item = stack.pop();
    if (!item) continue;
    rows.push({
      span: item.node.span,
      depth: item.depth,
      ancestorContinues: item.ancestorContinues,
      isLastSibling: item.isLastSibling,
      hasChildren: item.node.children.length > 0,
      provisional: item.node.provisional === true,
    });
    if (collapsed.has(item.node.span.spanId)) continue;
    for (let index = item.node.children.length - 1; index >= 0; index -= 1) {
      const child = item.node.children[index];
      if (!child) continue;
      const nextAncestors =
        item.depth === 0
          ? []
          : [...item.ancestorContinues, !item.isLastSibling].slice(0, MAX_TREE_VISUAL_DEPTH);
      stack.push({
        node: child,
        depth: item.depth + 1,
        ancestorContinues: nextAncestors,
        isLastSibling: index === item.node.children.length - 1,
      });
    }
  }
  return rows;
}

export function searchTraceSpans(spans: TraceSpanSummary[], query: string): TraceSpanSummary[] {
  const normalized = query.trim().toLowerCase();
  if (normalized.length === 0) return [];
  return [...spans]
    .sort(compareSpans)
    .filter((span) =>
      [span.name, span.observationKind, span.serviceName, span.model, span.spanId]
        .filter((value): value is string => typeof value === "string")
        .some((value) => value.toLowerCase().includes(normalized)),
    );
}

export function traceTimelineBounds(detail: TraceDetail): { startMs: number; durationMs: number } {
  const starts = detail.spans.map(spanStartMs).filter(Number.isFinite);
  const ends = detail.spans.map(spanEndMs).filter(Number.isFinite);
  const summaryStart = Date.parse(detail.summary.startedAt);
  const summaryEnd = Date.parse(detail.summary.endedAt);
  if (Number.isFinite(summaryStart)) starts.push(summaryStart);
  if (Number.isFinite(summaryEnd)) ends.push(summaryEnd);
  const startMs = starts.length > 0 ? Math.min(...starts) : 0;
  const endMs = ends.length > 0 ? Math.max(...ends) : startMs;
  return { startMs, durationMs: Math.max(1, endMs - startMs) };
}

export function spanTimelinePosition(
  span: TraceSpanSummary,
  bounds: { startMs: number; durationMs: number },
): { left: number; width: number } {
  const left = Math.max(0, Math.min(1, (spanStartMs(span) - bounds.startMs) / bounds.durationMs));
  const rawWidth = spanDurationMs(span) / bounds.durationMs;
  return {
    left: left * TIMELINE_WIDTH,
    width: Math.max(2, Math.min(TIMELINE_WIDTH - left * TIMELINE_WIDTH, rawWidth * TIMELINE_WIDTH)),
  };
}

export function rawTraceJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? "undefined";
  } catch {
    return String(value);
  }
}

export function jsonSyntaxTokens(json: string): Array<{
  text: string;
  type: "plain" | "key" | "string" | "number" | "boolean" | "null";
  start: number;
}> {
  const pattern =
    /("(?:\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"(?=\s*:)|"(?:\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\btrue\b|\bfalse\b|\bnull\b)/g;
  const tokens: Array<{
    text: string;
    type: "plain" | "key" | "string" | "number" | "boolean" | "null";
    start: number;
  }> = [];
  let cursor = 0;
  for (const match of json.matchAll(pattern)) {
    const text = match[0];
    const index = match.index ?? 0;
    if (index > cursor) {
      tokens.push({ text: json.slice(cursor, index), type: "plain", start: cursor });
    }
    const following = json.slice(index + text.length).trimStart();
    const type = text.startsWith('"')
      ? following.startsWith(":")
        ? "key"
        : "string"
      : text === "true" || text === "false"
        ? "boolean"
        : text === "null"
          ? "null"
          : "number";
    tokens.push({ text, type, start: index });
    cursor = index + text.length;
  }
  if (cursor < json.length) {
    tokens.push({ text: json.slice(cursor), type: "plain", start: cursor });
  }
  return tokens;
}

export function formattedPayloadRows(title: string, value: unknown): FormattedRow[] {
  if (value === null || value === undefined) return [];
  if (typeof value !== "object") {
    return [{ key: `scalar:${title}`, label: title, text: String(value) }];
  }
  if (Array.isArray(value)) return formattedArrayRows(value, title);

  const record = value as Record<string, unknown>;
  const rows: FormattedRow[] = [];
  if (typeof record.instructions === "string" && record.instructions.trim().length > 0) {
    rows.push({
      key: "instructions",
      label: "System",
      role: "system",
      text: record.instructions,
    });
  }
  for (const key of ["messages", "chatHistory", "history", "prompt", "choice"] as const) {
    const nested = record[key];
    if (Array.isArray(nested)) rows.push(...formattedArrayRows(nested, labelText(key)));
  }
  if (rows.length > 0) return rows;

  return Object.entries(record).map(([key, item]) => ({
    key: `property:${key}`,
    label: labelText(key),
    role: messageRole(item),
    text: payloadText(item),
  }));
}

function formattedArrayRows(values: unknown[], parentLabel: string): FormattedRow[] {
  return values.map((item, index) => {
    const role = messageRole(item);
    const type = isRecord(item) && typeof item.type === "string" ? item.type : undefined;
    const label = role ?? (type === undefined ? `${parentLabel} ${index + 1}` : labelText(type));
    return {
      key: `${parentLabel}:${index}`,
      label: labelText(label),
      role,
      text: payloadText(item),
    };
  });
}

function messageRole(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  if (typeof value.role === "string") return value.role.toLowerCase();
  if (value.type === "reasoning") return "reasoning";
  if (value.type === "tool_call" || value.type === "tool_result") return "tool";
  return undefined;
}

function payloadText(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(payloadText).filter(Boolean).join("\n");
  if (isRecord(value)) {
    for (const key of ["text", "content", "message", "value", "result"] as const) {
      if (key in value) {
        const text = payloadText(value[key]);
        if (text.length > 0 && text !== "undefined") return text;
      }
    }
  }
  return rawTraceJson(value);
}

export function labelText(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function compareSpans(left: TraceSpanSummary, right: TraceSpanSummary): number {
  try {
    const difference = BigInt(left.startTimeUnixNano) - BigInt(right.startTimeUnixNano);
    if (difference < 0n) return -1;
    if (difference > 0n) return 1;
  } catch {
    const difference = spanStartMs(left) - spanStartMs(right);
    if (difference !== 0) return difference;
  }
  return left.spanId.localeCompare(right.spanId);
}

export function nanoToMs(value: string): number {
  try {
    return Number(BigInt(value) / 1_000_000n);
  } catch {
    return 0;
  }
}

function spanStartMs(span: TraceSpanSummary): number {
  return nanoToMs(span.startTimeUnixNano);
}

export function spanDurationMs(span: TraceSpanSummary): number {
  return Math.max(0, nanoToMs(span.durationNano));
}

function spanEndMs(span: TraceSpanSummary): number {
  const end = nanoToMs(span.endTimeUnixNano);
  return end > 0 ? end : spanStartMs(span) + spanDurationMs(span);
}

export function resolveSelectedSpan(
  spans: TraceSpanSummary[],
  selectedSpanId?: string,
): TraceSpanSummary | undefined {
  if (selectedSpanId !== undefined) {
    const selected = spans.find((span) => span.spanId === selectedSpanId);
    if (selected !== undefined) return selected;
  }
  const forest = buildSpanForest(spans);
  return forest[0]?.span ?? [...spans].sort(compareSpans)[0];
}

const traceSpanViews = ["trajectory", "tree", "timeline", "graph"] as const;

export function isTraceSpanView(value: unknown): value is TraceSpanView {
  return typeof value === "string" && (traceSpanViews as readonly string[]).includes(value);
}

/**
 * The span view the user last worked in.
 *
 * The URL stays authoritative while a specific view is in the address (so links are shareable), but
 * opening another trace, the peek drawer, or compare starts from this instead of always resetting to
 * the default. People who read traces in Timeline should not re-pick it on every visit.
 */
export function readStoredTraceView(): TraceSpanView {
  return readStoredValue<TraceSpanView>(TRACE_VIEW_STORAGE_KEY, "trajectory", isTraceSpanView);
}

export function writeStoredTraceView(view: TraceSpanView): void {
  writeStoredValue(TRACE_VIEW_STORAGE_KEY, view);
}

export function writeStoredLayout(layout: Record<string, number>): void {
  writeStoredValue(TRACE_LAYOUT_STORAGE_KEY, layout);
}

/**
 * Panel widths for the trace split view, in percent per panel id.
 *
 * Stored through the shared `lens:ui:` namespace so sign-out clears it with every other UI
 * preference. A layout saved under the pre-namespace key is adopted on first read.
 */
export function readStoredLayout(): Record<string, number> | undefined {
  const stored = readStoredValue<Record<string, number>>(
    TRACE_LAYOUT_STORAGE_KEY,
    undefined as never,
    (value: unknown): value is Record<string, number> =>
      typeof value === "object" &&
      value !== null &&
      typeof (value as Record<string, unknown>)[NAVIGATION_PANEL_ID] === "number" &&
      typeof (value as Record<string, unknown>)[DETAIL_PANEL_ID] === "number",
  );
  return stored ?? readLegacyLayout();
}

function readLegacyLayout(): Record<string, number> | undefined {
  try {
    const value = JSON.parse(
      window.localStorage.getItem(LEGACY_TRACE_LAYOUT_STORAGE_KEY) ?? "null",
    ) as Record<string, unknown> | null;
    if (
      typeof value === "object" &&
      value !== null &&
      typeof value[NAVIGATION_PANEL_ID] === "number" &&
      typeof value[DETAIL_PANEL_ID] === "number"
    ) {
      return {
        [NAVIGATION_PANEL_ID]: value[NAVIGATION_PANEL_ID],
        [DETAIL_PANEL_ID]: value[DETAIL_PANEL_ID],
      };
    }
  } catch {
    // Invalid or unavailable storage falls back to the default layout.
  }
  return undefined;
}

export function toggleCollapsed(
  current: Set<string>,
  id: string,
  onChange: (value: Set<string>) => void,
) {
  const next = new Set(current);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  onChange(next);
}

const standardNumberFormat = new Intl.NumberFormat("en", { notation: "standard" });
const compactNumberFormat = new Intl.NumberFormat("en", { notation: "compact" });
const smallUsdFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 4,
  maximumFractionDigits: 6,
});
const standardUsdFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

export function formatNumber(value: number): string {
  return (value > 99_999 ? compactNumberFormat : standardNumberFormat).format(value);
}

export function formatDuration(value: number): string {
  if (value < 1) return `${Math.round(value * 1_000)}µs`;
  if (value < 1_000) return `${Math.round(value)}ms`;
  return `${(value / 1_000).toFixed(2)}s`;
}

export function formatCost(value: number | null): string {
  if (value === null) return "—";
  if (value > 0 && value < 0.0001) return "<$0.0001";
  return (value < 0.01 ? smallUsdFormat : standardUsdFormat).format(value);
}

export function formatTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : value;
}

export function formatNanoTimestamp(value: string): string {
  const date = new Date(nanoToMs(value));
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : value;
}

export function shortId(value: string): string {
  return value.length > 12 ? `${value.slice(0, 6)}…${value.slice(-4)}` : value;
}
