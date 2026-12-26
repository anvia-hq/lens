import { Badge } from "@lens/ui/components/badge";
import { ButtonPrimitive } from "@lens/ui/components/button";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { cn } from "@lens/ui/lib/utils";
import { ChevronRight } from "@mynaui/icons-react";
import type { FlatSpanNode } from "../types";
import { spanDurationMs } from "../utils/trace-detail";
import { TreeIndent } from "./tree-indent";
import { formatCost, formatDuration, formatNumber } from "../../../utils/format";

function renderTreeStatusBadge(provisional: boolean, status: string) {
  if (provisional) {
    return (
      <Badge className="my-auto mr-1 h-4 shrink-0 px-1 text-xs leading-none" variant="secondary">
        RUNNING
      </Badge>
    );
  }

  if (status === "error") {
    return (
      <Badge className="my-auto mr-1 h-4 shrink-0 px-1 text-xs leading-none" variant="destructive">
        ERROR
      </Badge>
    );
  }

  return null;
}

export function SpanTreeRow(props: {
  row: FlatSpanNode;
  selected: boolean;
  collapsed: boolean;
  onSelect: () => void;
  onToggle: () => void;
}) {
  const span = props.row.span;
  const spanButton = (
    <ButtonPrimitive
      className="flex min-w-0 flex-1 items-stretch text-left disabled:cursor-default"
      disabled={props.row.provisional}
      type="button"
      onClick={props.onSelect}
    >
      <TreeIndent row={props.row} collapsed={props.collapsed} />
      <span className="grid min-w-0 flex-1 content-center py-1.5 pr-2">
        <span className="truncate text-sm font-medium text-current" title={span.name}>
          {span.name}
        </span>
        <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          <span>{formatDuration(spanDurationMs(span))}</span>
          {span.totalTokens > 0 ? <span>{formatNumber(span.totalTokens)} tok</span> : null}
          {span.totalCost !== null ? <span>{formatCost(span.totalCost)}</span> : null}
        </span>
      </span>
      {renderTreeStatusBadge(props.row.provisional, span.status)}
    </ButtonPrimitive>
  );
  return (
    <div
      aria-level={props.row.depth + 1}
      aria-selected={props.selected}
      className={cn(
        "group flex h-11 min-w-0 items-stretch border-b border-border/40 border-l-2 border-l-transparent pr-2 pl-2.5 text-muted-foreground transition-colors",
        props.selected
          ? "border-l-viz-indigo bg-row-active text-foreground"
          : "hover:bg-row-hover hover:text-foreground",
      )}
      role="treeitem"
      tabIndex={-1}
    >
      {props.row.provisional ? (
        <WithTooltip
          description="Available once the trace finishes."
          label="Root span pending"
          side="bottom"
        >
          <span className="inline-flex min-w-0 flex-1 items-stretch">{spanButton}</span>
        </WithTooltip>
      ) : (
        spanButton
      )}
      {props.row.hasChildren ? (
        <WithTooltip
          label={props.collapsed ? "Expand children" : "Collapse children"}
          side="bottom"
        >
          <ButtonPrimitive
            aria-expanded={!props.collapsed}
            aria-label={props.collapsed ? `Expand ${span.name}` : `Collapse ${span.name}`}
            className="my-auto grid size-7 shrink-0 place-items-center rounded-md hover:bg-control-hover"
            type="button"
            onClick={props.onToggle}
          >
            <ChevronRight
              className={cn("size-3.5 transition-transform", !props.collapsed && "rotate-90")}
            />
          </ButtonPrimitive>
        </WithTooltip>
      ) : null}
    </div>
  );
}
