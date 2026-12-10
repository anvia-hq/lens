import { Button } from "@lens/ui/components/button";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { cn } from "@lens/ui/lib/utils";
import { ArrowDown, ArrowUp, ArrowUpDown } from "@mynaui/icons-react";

/**
 * Sortable table header. The active column shows its direction (up = ascending, down =
 * descending); inactive columns show a faint two-way arrow that strengthens on hover.
 */
export function SortHeaderButton(props: {
  label: string;
  active: boolean;
  order?: "asc" | "desc";
  onClick: () => void;
}) {
  const Icon = !props.active ? ArrowUpDown : props.order === "asc" ? ArrowUp : ArrowDown;
  // Name the next direction so the flip from ascending to descending is predictable.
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
