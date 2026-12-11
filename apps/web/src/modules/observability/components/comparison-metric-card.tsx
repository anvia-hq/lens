import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { cn } from "@lens/ui/lib/utils";
import type { ReactNode } from "react";
import { comparisonDelta } from "../utils";

export function ComparisonMetricCard(props: {
  label: string;
  value: string;
  current: number;
  previous: number;
  icon: ReactNode;
  deltaMode?: "relative" | "points";
  lowerIsBetter?: boolean;
}) {
  const delta = comparisonDelta(props.current, props.previous, props.deltaMode ?? "relative");
  const improved =
    delta.hasPreviousPeriodComparison && props.lowerIsBetter && delta.direction !== "flat"
      ? delta.direction === "down"
      : false;
  const worsened =
    delta.hasPreviousPeriodComparison && props.lowerIsBetter && delta.direction !== "flat"
      ? delta.direction === "up"
      : false;
  return (
    <div className="flex flex-col justify-between rounded-xl border border-border/65 bg-card/60 p-5 transition-colors hover:border-border">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-muted-foreground">{props.label}</span>
        <span className="shrink-0 text-muted-foreground/75 [&_svg]:size-4">{props.icon}</span>
      </div>
      <div className="mt-3 font-heading text-2xl font-medium tracking-tight tabular-nums text-foreground">
        {props.value}
      </div>
      <WithTooltip
        description={
          delta.hasPreviousPeriodComparison
            ? "Compared with the equally sized window immediately before the selected range."
            : "No earlier window to compare with for this range."
        }
        label={
          props.lowerIsBetter
            ? "Lower is better; the colour follows that direction."
            : "Higher is better; the colour follows that direction."
        }
        side="bottom"
      >
        <p
          className={cn(
            "mt-2 w-fit text-xs tabular-nums text-muted-foreground",
            improved && "text-status-success",
            worsened && "text-destructive",
          )}
        >
          <span aria-hidden="true">{delta.label}</span>
          {delta.hasPreviousPeriodComparison ? (
            <>
              {" "}
              <span className="text-muted-foreground" aria-hidden="true">
                vs previous period
              </span>
            </>
          ) : null}
          <span className="sr-only">
            {delta.accessibleLabel}
            {delta.hasPreviousPeriodComparison ? " compared with the previous period" : ""}
          </span>
        </p>
      </WithTooltip>
    </div>
  );
}
