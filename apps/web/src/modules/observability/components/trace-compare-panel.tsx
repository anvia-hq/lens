import type { SpanDetail, TraceDetail } from "@lens/contracts";
import { Badge } from "@lens/ui/components/badge";
import { Button, buttonVariants } from "@lens/ui/components/button";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { useStoredState } from "@lens/ui/hooks/use-stored-state";
import { cn } from "@lens/ui/lib/utils";
import { ArrowLeft, ExternalLink } from "@mynaui/icons-react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { api } from "../../../lib/api";
import type { TraceSpanView } from "../types";
import {
  buildTraceSpanForest,
  isTraceSpanView,
  TRACE_VIEW_STORAGE_KEY,
} from "../utils/trace-detail";
import { HeaderMetric } from "./header-metric";
import { ObservationGlyph } from "./observation-glyph";
import { SpanInspectorState } from "./span-inspector-state";
import { StatusPill } from "./status-pill";
import { TraceNavigator } from "./trace-navigator";
import {
  formatCost,
  formatDuration,
  formatNumber,
  formatTimestamp,
  shortId,
} from "../../../utils/format";

export function TraceComparePanel(props: { detail: TraceDetail; projectId: string }) {
  const summary = props.detail.summary;
  const forest = useMemo(() => buildTraceSpanForest(props.detail), [props.detail]);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [search, setSearch] = useState("");
  const [selectedSpanId, setSelectedSpanId] = useState<string>();

  const [storedView, setStoredView] = useStoredState<TraceSpanView>(
    TRACE_VIEW_STORAGE_KEY,
    "trajectory",
    isTraceSpanView,
  );
  const view: TraceSpanView = storedView === "graph" ? "trajectory" : storedView;
  const selected = props.detail.spans.find((span) => span.spanId === selectedSpanId);
  const selectedSpan = useQuery({
    queryKey: ["trace-span", props.projectId, summary.traceId, selectedSpanId],
    queryFn: ({ signal }) =>
      api<SpanDetail>(
        `/api/v1/projects/${props.projectId}/traces/${summary.traceId}/spans/${selectedSpanId}`,
        { signal },
      ),
    enabled: selected !== undefined,
    staleTime: 5 * 60 * 1_000,
  });
  return (
    <article className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border bg-background">
      <header className="shrink-0 border-b px-3 py-2.5">
        <div className="flex min-w-0 items-start gap-2">
          <ObservationGlyph
            kind={props.detail.spans[0]?.observationKind ?? "span"}
            status={summary.status}
            size="large"
          />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-base font-semibold" title={summary.name}>
                {summary.name}
              </h2>
              <StatusPill status={summary.status} />
            </div>
            <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
              <span>{formatTimestamp(summary.startedAt)}</span>
              <span aria-hidden="true">·</span>
              <WithTooltip description={summary.traceId} label="Trace ID" side="bottom">
                <span className="font-mono">{shortId(summary.traceId)}</span>
              </WithTooltip>
              <Badge className="h-5 px-1.5 text-xs" variant="outline">
                {summary.environment}
              </Badge>
              <Badge className="h-5 max-w-44 truncate px-1.5 text-xs" variant="outline">
                {summary.serviceName}
              </Badge>
            </div>
          </div>
          <WithTooltip
            description="Opens the full trace and its span inspector."
            label="Open full trace"
            side="bottom"
          >
            <Link
              aria-label={`Open ${summary.name}`}
              className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
              params={{ projectId: props.projectId, traceId: summary.traceId }}
              search={{}}
              to="/$projectId/traces/$traceId"
            >
              <ExternalLink />
            </Link>
          </WithTooltip>
        </div>
        <dl className="mt-2 grid grid-cols-4 gap-2 border-t pt-2">
          <HeaderMetric label="Duration" value={formatDuration(summary.durationMs)} />
          <HeaderMetric label="Spans" value={formatNumber(summary.spanCount)} />
          <HeaderMetric label="Tokens" value={formatNumber(summary.totalTokens)} />
          <HeaderMetric label="Cost" value={formatCost(summary.totalCost)} />
        </dl>
      </header>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <TraceNavigator
          allowGraph={false}
          collapsed={collapsed}
          detail={props.detail}
          forest={forest}
          search={search}
          selectedSpanId={selectedSpanId}
          view={view}
          onCollapsedChange={setCollapsed}
          onSearchChange={setSearch}
          onSelectSpan={setSelectedSpanId}
          onViewChange={setStoredView}
        />
        <div
          aria-hidden={selected === undefined}
          className={cn(
            "absolute inset-0 z-20 flex min-h-0 flex-col bg-background shadow-xl transition-transform duration-200",
            selected === undefined ? "pointer-events-none translate-x-full" : "translate-x-0",
          )}
        >
          {selected === undefined ? null : (
            <>
              <div className="shrink-0 border-b p-1.5">
                <Button variant="ghost" size="sm" onClick={() => setSelectedSpanId(undefined)}>
                  <ArrowLeft /> Back to spans
                </Button>
              </div>
              <div className="min-h-0 flex-1">
                <SpanInspectorState
                  error={selectedSpan.error}
                  loading={selectedSpan.isLoading}
                  selectedSpanId={selected.spanId}
                  span={selectedSpan.data}
                  onRetry={() => void selectedSpan.refetch()}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
