import { Alert, AlertAction, AlertDescription } from "@lens/ui/components/alert";
import { Button, buttonVariants } from "@lens/ui/components/button";
import { ChartContainer, ChartLegend, ChartLegendContent } from "@lens/ui/components/chart";
import {
  Activity,
  Danger as AlertCircle,
  Clock12 as Clock3,
  Database,
  Dollar as DollarSign,
  InfoCircle,
  LayersThree as Layers3,
  ChatMessages as MessagesSquare,
  Sparkles,
  Zap,
} from "@mynaui/icons-react";
import { Link } from "@tanstack/react-router";
import { Area, AreaChart, CartesianGrid, YAxis } from "recharts";
import { EmptyState } from "../../../components/empty-state";
import { ErrorAlert } from "../../../components/error-alert";
import { Page } from "../../../components/page";
import type { OverviewState } from "../hooks/use-overview";
import {
  latencyChartConfig,
  metricsTooltip,
  metricsXAxis,
  throughputChartConfig,
  tokenChartConfig,
} from "../utils/observability-charts";
import {
  formatCompactAxis,
  formatCost,
  formatDecimal,
  formatDuration,
  formatNumber,
  formatPercent,
} from "../utils/observability-view";
import {
  formatRelativeAge,
  formatShortEventDate,
  isOlderThanOverviewWindow,
  suggestOverviewRange,
} from "../utils/overview-range";
import { ComparisonMetricCard } from "./comparison-metric-card";
import { LiveBadge } from "./live-badge";
import { ModelBreakdownCard } from "./model-breakdown-card";
import { OverviewChartCard } from "./overview-chart-card";
import { OverviewSkeleton } from "./overview-skeleton";
import { RangeSelector } from "./range-selector";
import { ServiceBreakdownCard } from "./service-breakdown-card";
import { TokensByModelCard } from "./tokens-by-model-card";
import { ToolHealthCard } from "./tool-health-card";
import { TraceRankingCard } from "./trace-ranking-card";

export function OverviewView({ state }: { state: OverviewState }) {
  const {
    autoExpandedFrom,
    metrics,
    project,
    refreshInterval,
    search,
    setRange,
    setRefreshInterval,
    value,
  } = state;

  function renderContent() {
    if (metrics.isLoading) return <OverviewSkeleton />;

    if (metrics.isError) return <ErrorAlert error={metrics.error} />;

    if (!value || value.current.traces === 0) {
      if (value?.lastEventAt) {
        return (
          <RangeEmptyState
            projectId={project.id}
            range={search.range}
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
            text="Connect a Langfuse or OpenTelemetry exporter and activity will appear here."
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

    return (
      <>
        {autoExpandedFrom !== null ? (
          <AutoExpandedBanner
            fromRange={autoExpandedFrom}
            activeRange={search.range}
            lastEventAt={value.lastEventAt}
            onSwitchRange={setRange}
          />
        ) : (
          <StaleTelemetryBanner lastEventAt={value.lastEventAt} />
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <ComparisonMetricCard
            label="Total tokens"
            value={formatNumber(value.current.totalTokens)}
            current={value.current.totalTokens}
            previous={value.previous.totalTokens}
            icon={<Zap />}
          />
          <ComparisonMetricCard
            label="Total cost"
            value={formatCost(value.current.totalCost)}
            current={value.current.totalCost}
            previous={value.previous.totalCost}
            icon={<DollarSign />}
          />
          <ComparisonMetricCard
            label="Tokens / generation"
            value={formatDecimal(value.current.tokensPerGeneration)}
            current={value.current.tokensPerGeneration}
            previous={value.previous.tokensPerGeneration}
            icon={<Layers3 />}
          />
          <ComparisonMetricCard
            label="Active models"
            value={formatNumber(value.current.activeModels)}
            current={value.current.activeModels}
            previous={value.previous.activeModels}
            icon={<Database />}
          />
          <ComparisonMetricCard
            label="Traces"
            value={formatNumber(value.current.traces)}
            current={value.current.traces}
            previous={value.previous.traces}
            icon={<Activity />}
          />
          <ComparisonMetricCard
            label="Error rate"
            value={formatPercent(value.current.errorRate)}
            current={value.current.errorRate}
            previous={value.previous.errorRate}
            deltaMode="points"
            lowerIsBetter
            icon={<AlertCircle />}
          />
          <ComparisonMetricCard
            label="P95 generation duration"
            value={formatDuration(value.current.generationDurationP95Ms)}
            current={value.current.generationDurationP95Ms}
            previous={value.previous.generationDurationP95Ms}
            lowerIsBetter
            icon={<Clock3 />}
          />
          <ComparisonMetricCard
            label="Active sessions"
            value={formatNumber(value.current.activeSessions)}
            current={value.current.activeSessions}
            previous={value.previous.activeSessions}
            icon={<MessagesSquare />}
          />
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <OverviewChartCard title="Token usage" description="Input and output tokens over time">
            <ChartContainer className="h-72 w-full" config={tokenChartConfig}>
              <AreaChart data={value.series} margin={{ left: 0, right: 12 }}>
                <defs>
                  <OverviewAreaGradient
                    id="overview-input-tokens-gradient"
                    color="var(--color-inputTokens)"
                  />
                  <OverviewAreaGradient
                    id="overview-output-tokens-gradient"
                    color="var(--color-outputTokens)"
                  />
                </defs>
                <CartesianGrid vertical={false} />
                {metricsXAxis(search.range)}
                <YAxis
                  tickFormatter={formatCompactAxis}
                  tickLine={false}
                  axisLine={false}
                  width={42}
                />
                {metricsTooltip(search.range)}
                <Area
                  dataKey="inputTokens"
                  type="linear"
                  stroke="var(--color-inputTokens)"
                  strokeWidth={1.75}
                  fill="url(#overview-input-tokens-gradient)"
                  dot={false}
                  activeDot={{ r: 3, strokeWidth: 0 }}
                />
                <Area
                  dataKey="outputTokens"
                  type="linear"
                  stroke="var(--color-outputTokens)"
                  strokeWidth={1.5}
                  fill="url(#overview-output-tokens-gradient)"
                  dot={false}
                  activeDot={{ r: 3, strokeWidth: 0 }}
                />
                <ChartLegend content={<ChartLegendContent />} />
              </AreaChart>
            </ChartContainer>
          </OverviewChartCard>

          <OverviewChartCard
            title="Throughput and errors"
            description="Traces and LLM generations, with failed traces highlighted"
          >
            <ChartContainer className="h-72 w-full" config={throughputChartConfig}>
              <AreaChart data={value.series} margin={{ left: 0, right: 12 }}>
                <defs>
                  <OverviewAreaGradient
                    id="overview-generations-gradient"
                    color="var(--color-generations)"
                  />
                  <OverviewAreaGradient id="overview-traces-gradient" color="var(--color-traces)" />
                  <OverviewAreaGradient
                    id="overview-trace-errors-gradient"
                    color="var(--color-traceErrors)"
                  />
                </defs>
                <CartesianGrid vertical={false} />
                {metricsXAxis(search.range)}
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
                {metricsTooltip(search.range)}
                <Area
                  dataKey="generations"
                  type="linear"
                  stroke="var(--color-generations)"
                  strokeWidth={1.5}
                  fill="url(#overview-generations-gradient)"
                  dot={false}
                  activeDot={{ r: 3, strokeWidth: 0 }}
                />
                <Area
                  dataKey="traces"
                  type="linear"
                  stroke="var(--color-traces)"
                  strokeWidth={1.75}
                  fill="url(#overview-traces-gradient)"
                  dot={false}
                  activeDot={{ r: 3, strokeWidth: 0 }}
                />
                <Area
                  dataKey="traceErrors"
                  type="linear"
                  stroke="var(--color-traceErrors)"
                  strokeWidth={1.25}
                  strokeDasharray="4 4"
                  fill="url(#overview-trace-errors-gradient)"
                  dot={false}
                  activeDot={{ r: 3, strokeWidth: 0 }}
                />
                <ChartLegend content={<ChartLegendContent />} />
              </AreaChart>
            </ChartContainer>
          </OverviewChartCard>

          <OverviewChartCard
            title="Generation duration"
            description="P50 and P95 duration for generation observations"
          >
            <ChartContainer className="h-72 w-full" config={latencyChartConfig}>
              <AreaChart data={value.series} margin={{ left: 0, right: 12 }}>
                <defs>
                  <OverviewAreaGradient
                    id="overview-duration-p95-gradient"
                    color="var(--color-generationDurationP95Ms)"
                  />
                  <OverviewAreaGradient
                    id="overview-duration-p50-gradient"
                    color="var(--color-generationDurationP50Ms)"
                  />
                </defs>
                <CartesianGrid vertical={false} />
                {metricsXAxis(search.range)}
                <YAxis
                  tickFormatter={(item) => formatDuration(Number(item))}
                  tickLine={false}
                  axisLine={false}
                  width={58}
                />
                {metricsTooltip(search.range, true)}
                <Area
                  dataKey="generationDurationP95Ms"
                  type="linear"
                  stroke="var(--color-generationDurationP95Ms)"
                  strokeWidth={1.75}
                  fill="url(#overview-duration-p95-gradient)"
                  dot={false}
                  activeDot={{ r: 3, strokeWidth: 0 }}
                />
                <Area
                  dataKey="generationDurationP50Ms"
                  type="linear"
                  stroke="var(--color-generationDurationP50Ms)"
                  strokeWidth={1.5}
                  fill="url(#overview-duration-p50-gradient)"
                  dot={false}
                  activeDot={{ r: 3, strokeWidth: 0 }}
                />
                <ChartLegend content={<ChartLegendContent />} />
              </AreaChart>
            </ChartContainer>
          </OverviewChartCard>

          <TokensByModelCard models={value.models} />
        </div>

        <ModelBreakdownCard metrics={value} projectId={project.id} range={search.range} />

        <div className="grid gap-4 xl:grid-cols-2">
          <ServiceBreakdownCard metrics={value} projectId={project.id} range={search.range} />
          <ToolHealthCard metrics={value} />
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <TraceRankingCard
            title="Token-heavy traces"
            description="Highest token usage in this window"
            traces={value.topTokenTraces}
            projectId={project.id}
          />
          <TraceRankingCard
            title="Recent failures"
            description="Latest traces with an error"
            traces={value.recentErrors}
            projectId={project.id}
            emptyText="No failed traces in this window."
            tone="error"
          />
        </div>
      </>
    );
  }

  return (
    <Page
      title="Overview"
      description={
        value
          ? `${formatNumber(value.current.spans)} spans · ${formatNumber(value.current.activeUsers)} active users in this window`
          : "LLM usage, model efficiency, and operational health"
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          <RangeSelector value={search.range} onChange={setRange} />
          <LiveBadge interval={refreshInterval} onIntervalChange={setRefreshInterval} />
        </div>
      }
    >
      {renderContent()}
    </Page>
  );
}

function OverviewAreaGradient({ id, color }: { id: string; color: string }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={color} stopOpacity={0.24} />
      <stop offset="72%" stopColor={color} stopOpacity={0.06} />
      <stop offset="100%" stopColor={color} stopOpacity={0} />
    </linearGradient>
  );
}

function RangeEmptyState({
  projectId,
  range,
  lastEventAt,
  onSelectRange,
}: {
  projectId: string;
  range: OverviewState["search"]["range"];
  lastEventAt: string;
  onSelectRange: OverviewState["setRange"];
}) {
  const suggestedRange = suggestOverviewRange(range, lastEventAt);
  const olderThan30d = isOlderThanOverviewWindow(lastEventAt);
  const age = formatRelativeAge(lastEventAt);
  const shortDate = formatShortEventDate(lastEventAt);
  const when = shortDate ? `${age} (${shortDate})` : age;
  let description = `Last trace arrived ${when}. No completed traces matched the ${range} window.`;

  if (suggestedRange) {
    description = `Last trace arrived ${when}. Expand the window to inspect earlier activity.`;
  } else if (olderThan30d) {
    description = `Last trace arrived ${when}, outside the 30-day overview window.`;
  }

  return (
    <div className="rounded-xl border border-border/65 bg-card/60 p-6">
      <EmptyState
        icon={<Clock3 />}
        title={`No traces in the last ${range}`}
        text={description}
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            {suggestedRange ? (
              <Button type="button" onClick={() => onSelectRange(suggestedRange)}>
                Show last {suggestedRange}
              </Button>
            ) : null}
            {suggestedRange ? (
              <Link
                className={buttonVariants({ variant: "outline" })}
                to="/$projectId/traces"
                params={{ projectId }}
                search={{ range: suggestedRange }}
              >
                Open traces ({suggestedRange})
              </Link>
            ) : (
              <Link
                className={buttonVariants({ variant: "outline" })}
                to="/$projectId/connect"
                params={{ projectId }}
              >
                Check exporter setup
              </Link>
            )}
          </div>
        }
      />
    </div>
  );
}

function AutoExpandedBanner({
  fromRange,
  activeRange,
  lastEventAt,
  onSwitchRange,
}: {
  fromRange: OverviewState["search"]["range"];
  activeRange: OverviewState["search"]["range"];
  lastEventAt: string | null;
  onSwitchRange: OverviewState["setRange"];
}) {
  const lastSeenNote = lastEventAt ? ` (last trace ${formatRelativeAge(lastEventAt)})` : "";
  return (
    <Alert variant="info">
      <InfoCircle />
      <AlertDescription className="text-sm text-foreground">
        No activity in the last {fromRange} — showing the last {activeRange}
        {lastSeenNote}.
      </AlertDescription>
      <AlertAction>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 px-2.5 text-xs"
          onClick={() => onSwitchRange(fromRange)}
        >
          Switch to {fromRange}
        </Button>
      </AlertAction>
    </Alert>
  );
}

const STALE_TELEMETRY_WARNING_MS = 3_600_000;

function StaleTelemetryBanner({ lastEventAt }: { lastEventAt: string | null }) {
  if (lastEventAt === null) return null;

  const staleMs = Date.now() - new Date(lastEventAt).getTime();

  if (!Number.isFinite(staleMs) || staleMs < STALE_TELEMETRY_WARNING_MS) return null;

  const hours = Math.floor(staleMs / 3_600_000);
  const age = hours >= 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h` : `${hours}h`;
  return (
    <Alert variant="warning">
      <AlertCircle />
      <AlertDescription className="text-foreground">
        No telemetry has arrived for this project in the last {age}. Ingestion may be blocked —
        check the exporter and the system health page.
      </AlertDescription>
    </Alert>
  );
}
