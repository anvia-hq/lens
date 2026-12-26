import type { MetricsRangePreset } from "@lens/contracts";
import { metricsRangePresets } from "@lens/contracts";
import { Button } from "@lens/ui/components/button";
import { FieldSetPrimitive } from "@lens/ui/components/field";

export function RangeSelector(props: {
  value: MetricsRangePreset | null;
  onChange: (range: MetricsRangePreset) => void;
}) {
  return (
    <FieldSetPrimitive
      className="flex h-8 rounded-md border bg-background p-px"
      aria-label="Overview time range"
    >
      {metricsRangePresets.map((range) => (
        <Button
          key={range}
          type="button"
          size="sm"
          variant={props.value === range ? "secondary" : "ghost"}
          className="h-7 w-11 px-0"
          aria-pressed={props.value === range}
          onClick={() => props.onChange(range)}
        >
          {range}
        </Button>
      ))}
    </FieldSetPrimitive>
  );
}
