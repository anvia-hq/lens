import type { MetricsRangePreset } from "@lens/contracts";
import { Button } from "@lens/ui/components/button";
import { Clock12 as Clock3, InfoCircle } from "@mynaui/icons-react";
import type { ReactNode } from "react";
import { EmptyState } from "../../../components/empty-state";
import {
  formatRelativeAge,
  formatShortEventDate,
  isOlderThanOverviewWindow,
  suggestOverviewRange,
} from "../utils/overview-range";

export function RangeExpandedBar(props: {
  fromRange: MetricsRangePreset | null;
  activeRange: MetricsRangePreset | null;
  lastEventAt: string | null;
  onSwitchRange: (range: MetricsRangePreset) => void;
}) {
  const { activeRange, fromRange, lastEventAt, onSwitchRange } = props;

  if (fromRange === null || activeRange === null) return null;

  const lastSeenNote = lastEventAt ? ` (last activity ${formatRelativeAge(lastEventAt)})` : "";

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-info/25 bg-info/5 px-3 py-1.5 text-xs text-foreground"
    >
      <div className="flex items-center gap-2">
        <InfoCircle className="size-3.5 shrink-0 text-info" />
        <span>
          No activity in the last {fromRange} — showing the last {activeRange}
          {lastSeenNote}.
        </span>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-6 px-2 text-[11px]"
        onClick={() => onSwitchRange(fromRange)}
      >
        Switch to {fromRange}
      </Button>
    </div>
  );
}

export function ExplorerRangeEmptyState(props: {
  icon: ReactNode;
  noun: string;
  defaultTitle: string;
  defaultText: string;
  range: MetricsRangePreset | null;
  hasActiveFilters: boolean;
  lastEventAt: string | null;
  onSelectRange: (range: MetricsRangePreset) => void;
  onClearFilters?: () => void;
}) {
  if (props.hasActiveFilters) {
    return (
      <EmptyState
        icon={props.icon}
        title={props.defaultTitle}
        text="No items match the current filters."
        action={
          props.onClearFilters ? (
            <Button type="button" variant="outline" onClick={props.onClearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
      />
    );
  }

  if (props.range === null) {
    return (
      <EmptyState
        icon={<Clock3 />}
        title={`No ${props.noun} in this time range`}
        text="Try a longer period, or check the start and end times."
      />
    );
  }

  if (props.lastEventAt !== null) {
    const suggestedRange = suggestOverviewRange(props.range, props.lastEventAt);
    const olderThan30d = isOlderThanOverviewWindow(props.lastEventAt);

    if (suggestedRange !== null || olderThan30d) {
      const age = formatRelativeAge(props.lastEventAt);
      const shortDate = formatShortEventDate(props.lastEventAt);
      const when = shortDate ? `${age} (${shortDate})` : age;
      const text = suggestedRange
        ? `Last project activity arrived ${when}. Expand the time range to view earlier ${props.noun}.`
        : `Last project activity arrived ${when}, outside the 30-day window.`;

      return (
        <EmptyState
          icon={<Clock3 />}
          title={`No ${props.noun} in the last ${props.range}`}
          text={text}
          action={
            suggestedRange ? (
              <Button type="button" onClick={() => props.onSelectRange(suggestedRange)}>
                Show last {suggestedRange}
              </Button>
            ) : undefined
          }
        />
      );
    }
  }

  return <EmptyState icon={props.icon} title={props.defaultTitle} text={props.defaultText} />;
}
