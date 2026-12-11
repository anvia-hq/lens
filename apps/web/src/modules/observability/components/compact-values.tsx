import { Badge } from "@lens/ui/components/badge";
import { WithTooltip } from "@lens/ui/components/with-tooltip";

export function CompactValues({ values }: { values: string[] }) {
  if (values.length === 0) return "—";

  const remaining = values.slice(1);
  return (
    <div className="flex items-center gap-1">
      <Badge variant="outline">{values[0]}</Badge>
      {remaining.length > 0 ? (
        <WithTooltip align="start" label={remaining.join(", ")} side="bottom">
          <span
            aria-label={`${remaining.length} more: ${remaining.join(", ")}`}
            className="text-xs text-muted-foreground"
            role="img"
          >
            +{remaining.length}
          </span>
        </WithTooltip>
      ) : null}
    </div>
  );
}
