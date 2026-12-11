import type { ModelMetrics } from "@lens/contracts";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { formatCompactAxis, formatNumber, formatPercent } from "../utils/observability-view";
import { OverviewChartCard } from "./overview-chart-card";

const MODEL_COLORS = [
  "var(--viz-indigo)",
  "var(--viz-blue)",
  "var(--viz-gold)",
  "var(--viz-success)",
  "var(--viz-neutral)",
] as const;

const MAX_ROWS = 5;

function getModelColor(index: number, isOverflow = false): string {
  if (isOverflow) return "var(--viz-neutral)";

  return MODEL_COLORS[index % MODEL_COLORS.length] ?? "var(--viz-neutral)";
}

export function TokensByModelCard({ models }: { models: ModelMetrics[] }) {
  const totalTokens = models.reduce((sum, item) => sum + item.totalTokens, 0);
  const hasOverflow = models.length > MAX_ROWS;
  const visibleCount = hasOverflow ? MAX_ROWS - 1 : MAX_ROWS;
  const visible = models.slice(0, visibleCount);
  const overflow = hasOverflow ? models.slice(visibleCount) : [];
  const overflowTokens = overflow.reduce((sum, item) => sum + item.totalTokens, 0);
  const overflowInputTokens = overflow.reduce((sum, item) => sum + item.inputTokens, 0);
  const overflowOutputTokens = overflow.reduce((sum, item) => sum + item.outputTokens, 0);
  const overflowGenerations = overflow.reduce((sum, item) => sum + item.generations, 0);

  const rows: Array<ModelMetrics & { isOverflow?: boolean }> = hasOverflow
    ? [
        ...visible,
        {
          model: `+${overflow.length} other ${overflow.length === 1 ? "model" : "models"}`,
          generations: overflowGenerations,
          errors: 0,
          errorRate: 0,
          inputTokens: overflowInputTokens,
          outputTokens: overflowOutputTokens,
          totalTokens: overflowTokens,
          tokenShare: totalTokens > 0 ? overflowTokens / totalTokens : 0,
          tokensPerGeneration: 0,
          durationP95Ms: 0,
          isOverflow: true,
        },
      ]
    : visible;

  const maxTokens = Math.max(1, ...rows.map((item) => item.totalTokens));

  return (
    <OverviewChartCard
      title="Tokens by model"
      description="Share of total generation tokens"
      meta={
        totalTokens > 0 ? (
          <div className="grid shrink-0 text-right">
            <span className="font-mono text-sm font-medium tabular-nums text-foreground">
              {formatCompactAxis(totalTokens)}
            </span>
            <span className="font-logo text-[11px] tabular-nums text-muted-foreground">
              {models.length} {models.length === 1 ? "model" : "models"}
            </span>
          </div>
        ) : null
      }
    >
      {rows.length === 0 || totalTokens === 0 ? (
        <div className="flex min-h-72 items-center justify-center rounded-lg border border-dashed border-border/70 text-xs text-muted-foreground">
          No model token usage recorded in this window.
        </div>
      ) : (
        <div className="flex min-h-72 flex-col justify-between gap-4">
          <div className="grid gap-4">
            <div
              aria-hidden="true"
              className="flex h-2.5 w-full gap-1 overflow-hidden rounded-full bg-muted/60 p-0.5"
            >
              {rows.map((item, index) => {
                const pct = totalTokens > 0 ? (item.totalTokens / totalTokens) * 100 : 0;

                if (pct <= 0) return null;

                return (
                  <span
                    key={item.model ?? `unknown-${index}`}
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${Math.min(100, Math.max(2, pct))}%`,
                      backgroundColor: getModelColor(index, item.isOverflow),
                    }}
                  />
                );
              })}
            </div>

            <ul className="grid gap-3.5">
              {rows.map((item, index) => {
                const label = item.model ?? "Unknown model";
                const color = getModelColor(index, item.isOverflow);
                const rawBarWidth = Math.min(100, (item.totalTokens / maxTokens) * 100);
                const barWidth = item.totalTokens > 0 ? Math.max(2, rawBarWidth) : 0;
                const inputRatio =
                  item.totalTokens > 0
                    ? Math.min(100, Math.max(0, (item.inputTokens / item.totalTokens) * 100))
                    : 0;

                return (
                  <li key={item.model ?? `unknown-${index}`} className="grid gap-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <span className="truncate font-mono text-xs font-medium text-foreground">
                          {label}
                        </span>
                        <span className="hidden shrink-0 font-logo text-[11px] tabular-nums text-muted-foreground sm:inline">
                          {formatNumber(item.generations)} gen
                        </span>
                      </div>

                      <WithTooltip
                        label={label}
                        description={`${formatNumber(item.inputTokens)} input · ${formatNumber(item.outputTokens)} output`}
                        side="left"
                      >
                        <div className="flex shrink-0 items-baseline gap-2.5 font-mono text-xs tabular-nums">
                          <span className="font-medium text-foreground">
                            {formatNumber(item.totalTokens)}
                          </span>
                          <span className="w-11 text-right text-muted-foreground">
                            {formatPercent(item.tokenShare)}
                          </span>
                        </div>
                      </WithTooltip>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/70">
                      {barWidth > 0 ? (
                        <div
                          className="flex h-full overflow-hidden rounded-full"
                          style={{ width: `${barWidth}%` }}
                        >
                          <span
                            className="h-full"
                            style={{
                              width: `${inputRatio}%`,
                              backgroundColor: color,
                            }}
                          />
                          <span
                            className="h-full flex-1 opacity-40"
                            style={{ backgroundColor: color }}
                          />
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex items-center justify-between border-t border-border/50 pt-3 text-[11px] text-muted-foreground">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-xs bg-viz-indigo" aria-hidden="true" />
                Input tokens
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-xs bg-viz-indigo/40" aria-hidden="true" />
                Output tokens
              </span>
            </div>
            <span className="font-logo tabular-nums">{formatNumber(totalTokens)} total</span>
          </div>
        </div>
      )}
    </OverviewChartCard>
  );
}
