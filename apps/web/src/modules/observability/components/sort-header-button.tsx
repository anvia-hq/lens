import { Button } from "@lens/ui/components/button";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { cn } from "@lens/ui/lib/utils";
import { ArrowDown, ArrowUp, ArrowUpDown } from "@mynaui/icons-react";

function sortHeaderIcon(active: boolean, order?: "asc" | "desc") {
  if (!active) return ArrowUpDown;

  return order === "asc" ? ArrowUp : ArrowDown;
}

export function SortHeaderButton(props: {
  label: string;
  active: boolean;
  order?: "asc" | "desc";
  onClick: () => void;
}) {
  const Icon = sortHeaderIcon(props.active, props.order);

  const next = props.active && props.order === "asc" ? "descending" : "ascending";
  return (
    <WithTooltip
      description={`Search results re-sort by ${props.label.toLowerCase()}.`}
      label={`Sort ${next}`}
    >
      <Button
        aria-label={`Sort by ${props.label}${props.active && props.order ? `, currently ${props.order}` : ""}`}
        className={cn("group/sort -ml-3", props.active && "text-foreground")}
        size="sm"
        variant="ghost"
        onClick={props.onClick}
      >
        {props.label}
        <Icon
          aria-hidden
          className={cn(
            !props.active &&
              "text-muted-foreground opacity-40 transition-opacity group-hover/sort:opacity-100",
          )}
        />
      </Button>
    </WithTooltip>
  );
}
