import type { MetricPoint, Metrics, MetricsRangePreset } from "@lens/contracts";
import { Skeleton } from "@lens/ui/components/skeleton";
import { cn } from "@lens/ui/lib/utils";
import { ChevronRight } from "@mynaui/icons-react";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import {
  formatRelativeAge,
  isOlderThanOverviewWindow,
} from "../../observability/utils/overview-range";
import { savedFiltersSearch } from "../../observability/utils/saved-filters";
import type { ProjectWithRole } from "../types";

export type ProjectMetricsSnapshot = {
  data: Metrics | undefined;
  range?: MetricsRangePreset;
  isFallback?: boolean;
  isLoading: boolean;
  isError: boolean;
};

function formatCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;

  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;

  return String(Math.round(value));
}

function formatErrorRate(value: number): string {
  if (value <= 0) return "0%";

  const pct = value * 100;
  return pct < 1 ? `${pct.toFixed(1)}%` : `${pct.toFixed(pct >= 10 ? 0 : 1)}%`;
}

function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—";

  if (ms >= 1_000) return `${(ms / 1_000).toFixed(1)}s`;

  return `${Math.round(ms)}ms`;
}

function formatCost(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "$0.00";

  if (value < 0.01) return "<$0.01";

  return `$${value.toFixed(2)}`;
}

function formatLastActivity(iso: string | null): string {
  if (iso === null) return "Idle";

  const timestamp = Date.parse(iso);

  if (!Number.isFinite(timestamp)) return "Idle";

  const relative = formatRelativeAge(iso);
  return relative === "just now" ? "Just now" : relative;
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";

  const first = points[0];

  if (!first) return "";

  if (points.length === 1) return `M ${first.x} ${first.y}`;

  let path = `M ${first.x.toFixed(2)} ${first.y.toFixed(2)}`;

  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)] ?? first;
    const p1 = points[i] ?? first;
    const p2 = points[i + 1] ?? p1;
    const p3 = points[Math.min(points.length - 1, i + 2)] ?? p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = Math.min(54, Math.max(4, p1.y + (p2.y - p0.y) / 6));
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = Math.min(54, Math.max(4, p2.y - (p3.y - p1.y) / 6));

    path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }

  return path;
}

function statusDotClass(isError: boolean, isActive24h: boolean): string {
  if (isError) return "bg-status-error";

  if (isActive24h) return "bg-status-success";

  return "bg-border-strong";
}

function emptySparklineCopy(
  lastEventAt: string | null,
  range: MetricsRangePreset,
): { label: string; rightLabel: string } {
  if (isOlderThanOverviewWindow(lastEventAt)) {
    return { label: "No traces in last 30d", rightLabel: "30d+" };
  }

  if (lastEventAt !== null) {
    return { label: `Quiet in last ${range}`, rightLabel: range };
  }

  return { label: "No trace activity yet", rightLabel: range };
}

function TraceAreaSparkline({
  series,
  lastEventAt,
  range,
  isError,
}: {
  series: MetricPoint[];
  lastEventAt: string | null;
  range: MetricsRangePreset;
  isError: boolean;
}) {
  const gradientId = useId();
  const width = 280;
  const height = 56;
  const padTop = 8;
  const padBottom = 4;
  const plotHeight = height - padTop - padBottom;

  if (isError) {
    return (
      <div className="flex h-14 items-center justify-between rounded-lg border border-dashed border-border/70 px-3 text-xs text-muted-foreground">
        <span>Metrics unavailable</span>
        <span className="font-logo text-[11px]">{range}</span>
      </div>
    );
  }

  if (series.length < 2) {
    const empty = emptySparklineCopy(lastEventAt, range);
    return (
      <div className="flex h-14 items-center justify-between rounded-lg border border-dashed border-border/70 px-3 text-xs text-muted-foreground">
        <span>{empty.label}</span>
        <span className="font-logo text-[11px]">{empty.rightLabel}</span>
      </div>
    );
  }

  const maxTraces = Math.max(1, ...series.map((point) => point.traces));
  const stepX = width / (series.length - 1);
  const coords = series.map((point, index) => ({
    x: index * stepX,
    y: padTop + plotHeight - (point.traces / maxTraces) * plotHeight,
    traces: point.traces,
  }));

  const linePath = buildSmoothPath(coords);
  const last = coords[coords.length - 1];
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <div aria-hidden="true" className="relative h-14 w-full" data-slot="project-trace-sparkline">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--viz-indigo)" stopOpacity="0.28" />
            <stop offset="85%" stopColor="var(--viz-indigo)" stopOpacity="0.03" />
            <stop offset="100%" stopColor="var(--viz-indigo)" stopOpacity="0" />
          </linearGradient>
        </defs>

        <line
          x1="0"
          y1={height - padBottom}
          x2={width}
          y2={height - padBottom}
          stroke="var(--border)"
          strokeOpacity="0.55"
          strokeDasharray="2 3"
          vectorEffect="non-scaling-stroke"
        />

        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path
          d={linePath}
          fill="none"
          stroke="var(--viz-indigo)"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className="opacity-80 transition-opacity duration-200 group-hover:opacity-100"
        />
        {last ? (
          <circle
            cx={last.x}
            cy={last.y}
            r="2.75"
            fill="var(--viz-indigo)"
            stroke="var(--card)"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
      </svg>
    </div>
  );
}

export function ProjectTraceCard({
  project,
  metrics,
}: {
  project: ProjectWithRole;
  metrics?: ProjectMetricsSnapshot;
}) {
  const data = metrics?.data;
  const range = metrics?.range ?? "24h";
  const isFallback = metrics?.isFallback ?? false;
  const isLoading = metrics?.isLoading ?? false;
  const isError = metrics?.isError ?? false;
  const hasTraces = (data?.current.traces ?? 0) > 0;
  const isActive24h = hasTraces && !isFallback;
  const hasErrors = (data?.current.errors ?? 0) > 0;
  const activeModels = data?.current.activeModels ?? 0;

  return (
    <Link
      className="group block h-full outline-hidden"
      to="/$projectId"
      params={{ projectId: project.id }}
      search={savedFiltersSearch}
    >
      <article className="flex h-full flex-col justify-between overflow-hidden rounded-xl border border-border/80 bg-card transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-border-strong group-hover:shadow-sm group-focus-visible:ring-2 group-focus-visible:ring-ring dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] dark:group-hover:shadow-[0_12px_28px_-14px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.08)]">
        <div className="flex flex-1 flex-col gap-4 p-5 pb-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-1.5">
              <h2 className="truncate text-[15px] font-medium tracking-[-0.015em] text-foreground">
                {project.name}
              </h2>
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-foreground" />
            </div>

            {isLoading ? (
              <Skeleton className="h-5 w-16 shrink-0 rounded-full" />
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted/70 px-2 py-0.5 font-logo text-[11px] tabular-nums text-muted-foreground">
                <span
                  aria-hidden="true"
                  className={cn("size-1.5 rounded-full", statusDotClass(isError, isActive24h))}
                />
                {isError ? "Unavailable" : formatLastActivity(data?.lastEventAt ?? null)}
              </span>
            )}
          </div>

          <div className="flex items-baseline justify-between gap-3">
            {isLoading ? (
              <Skeleton className="h-8 w-24 rounded" />
            ) : (
              <div className="flex items-baseline gap-2">
                <span className="font-heading text-[28px] leading-none font-medium tracking-[-0.03em] tabular-nums text-foreground">
                  {data ? formatCount(data.current.traces) : "—"}
                </span>
                <span className="text-xs text-muted-foreground">traces · {range}</span>
              </div>
            )}

            {isLoading ? <Skeleton className="h-4 w-14 rounded" /> : null}
            {!isLoading && activeModels > 0 ? (
              <span className="font-logo text-[11px] tabular-nums text-muted-foreground">
                {activeModels} {activeModels === 1 ? "model" : "models"}
              </span>
            ) : null}
          </div>

          {isLoading ? (
            <Skeleton className="h-14 w-full rounded-lg" />
          ) : (
            <TraceAreaSparkline
              series={hasTraces ? (data?.series ?? []) : []}
              lastEventAt={data?.lastEventAt ?? null}
              range={range}
              isError={isError}
            />
          )}
        </div>

        <footer className="grid grid-cols-3 divide-x divide-border/50 border-t border-border/60 bg-muted/25 py-3">
          {isLoading ? (
            <>
              <div className="px-4">
                <Skeleton className="h-7 w-full rounded" />
              </div>
              <div className="px-4">
                <Skeleton className="h-7 w-full rounded" />
              </div>
              <div className="px-4">
                <Skeleton className="h-7 w-full rounded" />
              </div>
            </>
          ) : (
            <>
              <div className="grid min-w-0 gap-0.5 px-4">
                <span className="text-[11px] text-muted-foreground">Errors</span>
                {hasTraces && data ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 truncate font-mono text-xs font-medium tabular-nums",
                      hasErrors ? "text-status-error" : "text-foreground",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        hasErrors ? "bg-status-error" : "bg-status-success",
                      )}
                    />
                    {formatErrorRate(data.current.errorRate)}
                  </span>
                ) : (
                  <span className="truncate font-mono text-xs font-medium tabular-nums text-muted-foreground">
                    —
                  </span>
                )}
              </div>
              <div className="grid min-w-0 gap-0.5 px-4">
                <span className="text-[11px] text-muted-foreground">P95 latency</span>
                <span
                  className={cn(
                    "truncate font-mono text-xs font-medium tabular-nums",
                    hasTraces ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {hasTraces && data ? formatLatency(data.current.generationDurationP95Ms) : "—"}
                </span>
              </div>
              <div className="grid min-w-0 gap-0.5 px-4">
                <span className="text-[11px] text-muted-foreground">{range} spend</span>
                <span
                  className={cn(
                    "truncate font-mono text-xs font-medium tabular-nums",
                    hasTraces ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {hasTraces && data ? formatCost(data.current.totalCost) : "—"}
                </span>
              </div>
            </>
          )}
        </footer>
      </article>
    </Link>
  );
}
