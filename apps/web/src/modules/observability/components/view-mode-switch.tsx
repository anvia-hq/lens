import { ButtonPrimitive } from "@lens/ui/components/button";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { cn } from "@lens/ui/lib/utils";
import {
  Activity,
  GitMerge as FlowArrow,
  ChartBar as GanttChartSquare,
  GitBranch as ListTree,
} from "@mynaui/icons-react";
import type { TraceSpanView } from "../types";
import { labelText } from "../utils/trace-detail";

const modeDescriptions = {
  trajectory: "Conversation turns, messages, and steps in reading order",
  tree: "Span hierarchy with parent and child calls",
  timeline: "Duration bars on a shared time axis",
  graph: "Node layout of how spans connect",
} as const;

export function ViewModeSwitch(props: {
  value: TraceSpanView;
  allowGraph?: boolean;
  onChange: (view: TraceSpanView) => void;
}) {
  const modes: Array<readonly [TraceSpanView, typeof Activity]> = [
    ["trajectory", Activity],
    ["tree", ListTree],
    ["timeline", GanttChartSquare],
  ];

  if (props.allowGraph !== false) {
    modes.push(["graph", FlowArrow]);
  }

  return (
    <div className="flex h-8 shrink-0 items-center rounded-md border bg-muted/50 p-0.5">
      {modes.map(([view, Icon]) => (
        <WithTooltip
          description={modeDescriptions[view]}
          key={view}
          label={`${labelText(view)} view`}
          side="bottom"
        >
          <ButtonPrimitive
            aria-label={`${labelText(view)} view`}
            aria-pressed={props.value === view}
            className={cn(
              "flex h-6 items-center gap-1 rounded px-1.5 text-xs font-medium text-muted-foreground",
              props.value === view && "bg-background text-foreground shadow-sm",
            )}
            type="button"
            onClick={() => props.onChange(view)}
          >
            <Icon className="size-3.5" />
            <span className="hidden xl:inline">{labelText(view)}</span>
          </ButtonPrimitive>
        </WithTooltip>
      ))}
    </div>
  );
}
