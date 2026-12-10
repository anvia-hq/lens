import { WithTooltip } from "@lens/ui/components/with-tooltip";
import type { ReactNode } from "react";

export function MetricPill(props: {
  icon: ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  const pill = (
    <div className="flex min-w-0 items-center gap-1.5 rounded border bg-muted/20 px-2 py-0.5 text-xs">
      <span className="text-muted-foreground [&_svg]:size-3">{props.icon}</span>
      <span className="text-muted-foreground">{props.label}</span>
      <span className="max-w-44 truncate font-mono font-medium">{props.value}</span>
    </div>
  );
  if (props.hint === undefined) return pill;
  // The value is often truncated, so the hint restates it in full next to what it measures.
  return (
    <WithTooltip description={props.hint} label={props.label} side="bottom">
      {pill}
    </WithTooltip>
  );
}
