import type {
  InsightCategory,
  InsightItem,
  InsightSeverity,
  MetricsRangePreset,
} from "@lens/contracts";
import { Alert, AlertAction, AlertDescription } from "@lens/ui/components/alert";
import { Badge } from "@lens/ui/components/badge";
import { Button, ButtonPrimitive, buttonVariants } from "@lens/ui/components/button";
import { Skeleton } from "@lens/ui/components/skeleton";
import { cn } from "@lens/ui/lib/utils";
import {
  Danger as AlertCircle,
  Check,
  CheckCircle,
  ChevronRight,
  Clock12 as Clock3,
  Copy,
  FlaskConical as Flask,
  InfoCircle,
  Refresh,
  Sparkles,
  Wrench,
  Zap,
} from "@mynaui/icons-react";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { EmptyState } from "../../../components/empty-state";
import { ErrorAlert } from "../../../components/error-alert";
import { Page } from "../../../components/page";
import { notify } from "../../projects/utils";
import type { InsightSeverityFilter, InsightsState } from "../hooks/use-insights";
import { formatDuration, formatNumber, formatPercent } from "../utils/observability-view";
import {
  formatRelativeAge,
  formatShortEventDate,
  isOlderThanOverviewWindow,
  suggestOverviewRange,
} from "../utils/overview-range";
import { LiveBadge } from "./live-badge";
import { RangeSelector } from "./range-selector";

const CATEGORY_META: Record<InsightCategory, { label: string; icon: typeof Refresh }> = {
  tool_loop: { label: "Tool loop", icon: Refresh },
  silent_tool_error: { label: "Silent tool error", icon: Wrench },
  error_cluster: { label: "Error cluster", icon: AlertCircle },
  latency_regression: { label: "Latency regression", icon: Clock3 },
  token_spike: { label: "Token spike", icon: Zap },
  eval_regression: { label: "Eval regression", icon: Flask },
};

const SEVERITY_FILTERS: Array<{ id: InsightSeverityFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "high", label: "High" },
  { id: "medium", label: "Medium" },
  { id: "low", label: "Low" },
];

function severityBadgeVariant(severity: InsightSeverity) {
  if (severity === "high") return "destructive-light" as const;

  if (severity === "medium") return "warning-light" as const;

  return "info-light" as const;
}

function buildInvestigationBrief(
  projectName: string,
  range: MetricsRangePreset,
  item: InsightItem,
): string {
  const sampleLines = item.sampleTraces.map(
    (trace) =>
      `- \`${trace.traceId}\` (${trace.name} · ${trace.serviceName} · ${formatDuration(trace.durationMs)} · ${trace.status})`,
  );
  const lines = [
    `Investigate this recurring issue in Anvia Lens project "${projectName}" (${range} window):`,
    "",
    `Issue: ${item.title}`,
    `Severity: ${item.severity.toUpperCase()} · Category: ${CATEGORY_META[item.category].label}`,
    `Impact: ${item.affectedTraces} traces (${formatPercent(item.trafficShare)} of traffic) · ${item.metricLabel}`,
    `Summary: ${item.summary}`,
    `Suggested direction: ${item.recommendation}`,
  ];

  if (sampleLines.length > 0) {
    lines.push("", "Sample trace IDs to inspect via Lens MCP:", ...sampleLines);
  }

  lines.push(
    "",
    "Use Lens MCP to inspect the span tree, tool inputs/outputs, and error messages for these traces, identify the root cause in the codebase, and propose a targeted fix with a regression test.",
  );
  return lines.join("\n");
}

function buildTracesSearchForInsight(item: InsightItem, range: MetricsRangePreset) {
  return {
    range,
    services: item.serviceName ? [item.serviceName] : undefined,
    models: item.model ? [item.model] : undefined,
    statuses: item.category === "error_cluster" ? (["error"] as "error"[]) : undefined,
  };
}

export function InsightsView({ state }: { state: InsightsState }) {
  const {
    autoExpandedFrom,
    categoryFilter,
    filteredItems,
    insights,
    project,
    range,
    refreshInterval,
    setCategoryFilter,
    setRange,
    setRefreshInterval,
    setSeverityFilter,
    severityFilter,
    value,
  } = state;

  const availableCategories = Array.from(
    new Set((value?.items ?? []).map((item) => item.category)),
  );

  function renderContent() {
    if (insights.isLoading) return <InsightsSkeleton />;

    if (insights.isError) return <ErrorAlert error={insights.error} />;

    if (!value || (value.scannedTraces === 0 && value.items.length === 0)) {
      if (value?.lastEventAt) {
        return (
          <InsightsRangeEmptyState
            range={range}
            lastEventAt={value.lastEventAt}
            onSelectRange={setRange}
          />
        );
      }

      return (
        <div className="rounded-xl border border-border/65 bg-card/60 p-6">
          <EmptyState
            icon={<Sparkles />}
            title="Waiting for your first trace"
            text="Connect an OpenTelemetry or Langfuse exporter and Insights will automatically surface recurring issues."
            action={
              <Link
                className={buttonVariants()}
                to="/$projectId/connect"
                params={{ projectId: project.id }}
              >
                Connect an app
              </Link>
            }
          />
        </div>
      );
    }

    const affectedShare =
      value.scannedTraces > 0 ? Math.min(1, value.summary.affectedTraces / value.scannedTraces) : 0;

    return (
      <>
        {autoExpandedFrom !== null ? (
          <Alert variant="info">
            <InfoCircle />
            <AlertDescription className="text-sm text-foreground">
              No traces scanned in the last {autoExpandedFrom} — showing the last {range}
              {value.lastEventAt ? ` (last trace ${formatRelativeAge(value.lastEventAt)})` : ""}.
            </AlertDescription>
            <AlertAction>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2.5 text-xs"
                onClick={() => setRange(autoExpandedFrom)}
              >
                Switch to {autoExpandedFrom}
              </Button>
            </AlertAction>
          </Alert>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label="Issues detected"
            value={formatNumber(value.summary.total)}
            detail={
              value.summary.high > 0
                ? `${value.summary.high} high · ${value.summary.medium} medium`
                : "No high-severity clusters"
            }
            accent={value.summary.high > 0 ? "error" : "neutral"}
          />
          <SummaryCard
            label="Affected traces"
            value={formatNumber(value.summary.affectedTraces)}
            detail={`${formatPercent(affectedShare)} of ${formatNumber(value.scannedTraces)} scanned`}
          />
          <SummaryCard
            label="Traces scanned"
            value={formatNumber(value.scannedTraces)}
            detail={`${formatNumber(value.scannedSpans)} spans analyzed`}
          />
          <SummaryCard
            label="Signal health"
            value={value.summary.total === 0 ? "Clean" : `${value.summary.high} high`}
            detail={
              value.summary.total === 0
                ? "No loops, silent errors, or spikes"
                : `${availableCategories.length} active ${availableCategories.length === 1 ? "pattern" : "patterns"}`
            }
            accent={value.summary.total === 0 ? "success" : "neutral"}
          />
        </div>

        {value.items.length === 0 ? (
          <div className="rounded-xl border border-border/70 bg-card/60 p-8">
            <EmptyState
              icon={<CheckCircle className="text-status-success" />}
              title="No recurring issues detected"
              text={`Scanned ${formatNumber(value.scannedTraces)} traces and ${formatNumber(value.scannedSpans)} spans in the last ${range} with no tool loops, silent tool errors, repeat error clusters, or latency regressions.`}
            />
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-border/80 bg-card/70 p-0.5">
                  {SEVERITY_FILTERS.map((option) => {
                    const active = severityFilter === option.id;
                    return (
                      <ButtonPrimitive
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSeverityFilter(option.id)}
                        className={cn(
                          "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                          active
                            ? "bg-secondary text-foreground"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {option.label}
                      </ButtonPrimitive>
                    );
                  })}
                </div>

                {availableCategories.length > 1 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <CategoryChip
                      active={categoryFilter === "all"}
                      label="All patterns"
                      onClick={() => setCategoryFilter("all")}
                    />
                    {availableCategories.map((category) => (
                      <CategoryChip
                        key={category}
                        active={categoryFilter === category}
                        label={CATEGORY_META[category].label}
                        onClick={() => setCategoryFilter(category)}
                      />
                    ))}
                  </div>
                ) : null}
              </div>

              <span className="font-logo text-xs tabular-nums text-muted-foreground">
                Showing {filteredItems.length} of {value.items.length}
              </span>
            </div>

            {filteredItems.length === 0 ? (
              <div className="rounded-xl border border-border/70 bg-card/60 p-6">
                <EmptyState
                  icon={<Sparkles />}
                  title="No matching insights"
                  text="No detected issues match the selected severity and pattern filters."
                  action={
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setSeverityFilter("all");
                        setCategoryFilter("all");
                      }}
                    >
                      Reset filters
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="grid gap-3.5">
                {filteredItems.map((item) => (
                  <InsightCard
                    key={item.id}
                    item={item}
                    projectId={project.id}
                    projectName={project.name}
                    range={range}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </>
    );
  }

  return (
    <Page
      title="Insights"
      description={
        value
          ? `Automated anomaly detection across ${formatNumber(value.scannedTraces)} traces in the last ${range}`
          : "Automated detection of tool loops, silent tool errors, failure clusters, and regressions"
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          <RangeSelector value={range} onChange={setRange} />
          <LiveBadge interval={refreshInterval} onIntervalChange={setRefreshInterval} />
        </div>
      }
    >
      {renderContent()}
    </Page>
  );
}

function SummaryCard(props: {
  label: string;
  value: string;
  detail: string;
  accent?: "error" | "success" | "neutral";
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-border/80 bg-card px-4 py-3.5 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
      <span className="text-xs text-muted-foreground">{props.label}</span>
      <div className="flex items-baseline gap-2">
        <span
          className={cn(
            "font-heading text-2xl leading-none font-medium tracking-[-0.025em] tabular-nums",
            props.accent === "error" && "text-status-error",
            props.accent === "success" && "text-status-success",
            (!props.accent || props.accent === "neutral") && "text-foreground",
          )}
        >
          {props.value}
        </span>
      </div>
      <span className="font-logo text-[11px] text-muted-foreground">{props.detail}</span>
    </div>
  );
}

function CategoryChip(props: { active: boolean; label: string; onClick: () => void }) {
  return (
    <ButtonPrimitive
      type="button"
      aria-pressed={props.active}
      onClick={props.onClick}
      className={cn(
        "cursor-pointer rounded-md border px-2.5 py-1 text-xs transition-colors outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
        props.active
          ? "border-border-strong bg-secondary text-foreground"
          : "border-border/70 bg-transparent text-muted-foreground hover:border-border-strong hover:text-foreground",
      )}
    >
      {props.label}
    </ButtonPrimitive>
  );
}

function InsightCard(props: {
  item: InsightItem;
  projectId: string;
  projectName: string;
  range: MetricsRangePreset;
}) {
  const { item, projectId, projectName, range } = props;
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const meta = CATEGORY_META[item.category];
  const CategoryIcon = meta.icon;
  const scopeTags = [item.serviceName, item.toolName, item.model, item.suiteName].filter(
    (entry): entry is string => entry !== null && entry.length > 0,
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const copyBrief = async () => {
    if (!navigator.clipboard?.writeText) {
      notify("Could not copy brief to clipboard", "error");
      return;
    }

    try {
      await navigator.clipboard.writeText(buildInvestigationBrief(projectName, range, item));
      setCopied(true);

      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }

      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2_000);
    } catch {
      setCopied(false);
      notify("Could not copy brief to clipboard", "error");
    }
  };

  return (
    <article className="overflow-hidden rounded-xl border border-border/80 bg-card dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
      <div className="grid gap-3.5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={severityBadgeVariant(item.severity)} size="sm" className="capitalize">
              {item.severity}
            </Badge>
            <Badge variant="outline" size="sm" className="gap-1 font-normal text-muted-foreground">
              <CategoryIcon className="size-3" />
              {meta.label}
            </Badge>
            <span className="font-logo text-xs tabular-nums text-muted-foreground">
              {item.affectedTraces} {item.affectedTraces === 1 ? "trace" : "traces"}
            </span>
            <span aria-hidden="true" className="text-border-strong">
              ·
            </span>
            <span className="font-mono text-xs text-foreground/90">{item.metricLabel}</span>
          </div>

          <span className="font-logo text-[11px] tabular-nums text-muted-foreground">
            Last seen {formatRelativeAge(item.lastSeenAt)}
          </span>
        </div>

        <div className="grid gap-1">
          <h2 className="text-[15px] font-medium tracking-[-0.015em] text-foreground">
            {item.title}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{item.summary}</p>
        </div>

        <div className="rounded-lg border border-border/60 bg-muted/30 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">Suggested fix: </span>
          {item.recommendation}
        </div>

        {item.sampleTraces.length > 0 ? (
          <div className="grid gap-1.5">
            <span className="font-logo text-[11px] uppercase tracking-wider text-muted-foreground">
              Sample affected traces
            </span>
            <div className="divide-y divide-border/50 overflow-hidden rounded-lg border border-border/60 bg-background/40">
              {item.sampleTraces.slice(0, 3).map((trace) => (
                <Link
                  key={trace.traceId}
                  to="/$projectId/traces/$traceId"
                  params={{ projectId, traceId: trace.traceId }}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs transition-colors hover:bg-row-hover"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        trace.status === "error" ? "bg-status-error" : "bg-status-success",
                      )}
                    />
                    <span className="truncate font-medium text-foreground">{trace.name}</span>
                    <span className="hidden truncate font-mono text-[11px] text-muted-foreground sm:inline">
                      {trace.serviceName}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 font-mono text-[11px] tabular-nums text-muted-foreground">
                    <span>{formatDuration(trace.durationMs)}</span>
                    <span>{formatRelativeAge(trace.startedAt)}</span>
                    <ChevronRight className="size-3.5 text-muted-foreground/70" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-muted/20 px-5 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {scopeTags.map((tag, index) => (
            <span key={`${tag}-${index}`} className="inline-flex items-center gap-2">
              {index > 0 ? <span aria-hidden="true">·</span> : null}
              <span className="font-mono text-[11px]">{tag}</span>
            </span>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={copyBrief}
          >
            {copied ? (
              <Check className="size-3.5 text-status-success" />
            ) : (
              <Copy className="size-3.5" />
            )}
            {copied ? "Copied MCP brief" : "Investigate with AI (MCP)"}
          </Button>
          {item.category === "eval_regression" ? (
            <Link
              className={buttonVariants({
                size: "sm",
                variant: "secondary",
                className: "h-7 text-xs",
              })}
              to="/$projectId/evaluations/results"
              params={{ projectId }}
              search={{
                range,
                suites: item.suiteName ? [item.suiteName] : undefined,
                outcomes: ["fail"],
              }}
            >
              Inspect evals
            </Link>
          ) : (
            <Link
              className={buttonVariants({
                size: "sm",
                variant: "secondary",
                className: "h-7 text-xs",
              })}
              to="/$projectId/traces"
              params={{ projectId }}
              search={buildTracesSearchForInsight(item, range)}
            >
              Inspect traces
            </Link>
          )}
        </div>
      </footer>
    </article>
  );
}

function InsightsRangeEmptyState(props: {
  range: MetricsRangePreset;
  lastEventAt: string;
  onSelectRange: (range: MetricsRangePreset) => void;
}) {
  const suggested = suggestOverviewRange(props.range, props.lastEventAt);
  const olderThan30d = isOlderThanOverviewWindow(props.lastEventAt);
  const age = formatRelativeAge(props.lastEventAt);
  const shortDate = formatShortEventDate(props.lastEventAt);
  const when = shortDate ? `${age} (${shortDate})` : age;
  let text = `Last trace arrived ${when}. No completed traces matched the ${props.range} window.`;

  if (suggested) {
    text = `Last trace arrived ${when}. Expand the window to analyze earlier activity.`;
  } else if (olderThan30d) {
    text = `Last trace arrived ${when}, outside the 30-day insights window.`;
  }

  return (
    <div className="rounded-xl border border-border/65 bg-card/60 p-6">
      <EmptyState
        icon={<Clock3 />}
        title={`No traces scanned in the last ${props.range}`}
        text={text}
        action={
          suggested ? (
            <Button type="button" onClick={() => props.onSelectRange(suggested)}>
              Show last {suggested}
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}

function InsightsSkeleton() {
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {["k1", "k2", "k3", "k4"].map((key) => (
          <Skeleton key={key} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-52 rounded-xl" />
      <Skeleton className="h-52 rounded-xl" />
    </div>
  );
}
