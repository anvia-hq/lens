import type { MetricsRangePreset } from "@lens/contracts";
import { Button } from "@lens/ui/components/button";
import { Calendar } from "@lens/ui/components/calendar";
import { Field, FieldLabel } from "@lens/ui/components/field";
import { Form } from "@lens/ui/components/form";
import { Input } from "@lens/ui/components/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@lens/ui/components/popover";
import { Calendar as CalendarIcon } from "@mynaui/icons-react";
import { useState } from "react";
import type { TimeRange } from "../types";
import {
  customRange,
  customRangeFromDraft,
  draftFromCustomRange,
  formatCustomRange,
  type CustomRange,
} from "../utils/custom-range";
import { RangeSelector } from "./range-selector";

export function TimeRangeSelector(props: {
  value: TimeRange;
  onChange: (changes: { range: MetricsRangePreset } | CustomRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const custom = customRange(props.value);
  return (
    <div className="flex items-center gap-1">
      <RangeSelector
        value={custom === null ? props.value.range : null}
        onChange={(range) => props.onChange({ range })}
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              className="h-8"
              variant={custom === null ? "outline" : "secondary"}
              size="sm"
              aria-label={
                custom === null
                  ? "Custom time range"
                  : `Custom time range: ${formatCustomRange(custom)}`
              }
            />
          }
        >
          <CalendarIcon />
          {custom === null ? "Custom" : formatCustomRange(custom)}
        </PopoverTrigger>
        <PopoverContent align="end" className="w-auto">
          <PopoverTitle>Custom time range</PopoverTitle>
          <CustomRangeForm
            value={custom}
            onApply={(range) => {
              props.onChange(range);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

function CustomRangeForm(props: {
  value: CustomRange | null;
  onApply: (range: CustomRange) => void;
}) {
  const [draft, setDraft] = useState(() => draftFromCustomRange(props.value));
  const range = customRangeFromDraft(draft);
  return (
    <Form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();

        if (range !== null) props.onApply(range);
      }}
    >
      <Calendar
        className="mx-auto p-0"
        mode="range"
        defaultMonth={draft.days.from}
        selected={draft.days}
        onSelect={(days) => setDraft({ ...draft, days: days ?? { from: undefined } })}
        disabled={{ after: new Date() }}
      />
      <div className="grid grid-cols-2 gap-2">
        <Field>
          <FieldLabel htmlFor="custom-range-from">Start time</FieldLabel>
          <Input
            id="custom-range-from"
            type="time"
            required
            value={draft.fromTime}
            onChange={(event) => setDraft({ ...draft, fromTime: event.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="custom-range-to">End time</FieldLabel>
          <Input
            id="custom-range-to"
            type="time"
            required
            value={draft.toTime}
            onChange={(event) => setDraft({ ...draft, toTime: event.target.value })}
          />
        </Field>
      </div>
      <p className="max-w-56 text-xs text-muted-foreground" role="status">
        {rangeHint(draft.days.from !== undefined, range)}
      </p>
      <Button type="submit" size="sm" disabled={range === null}>
        Apply
      </Button>
    </Form>
  );
}

function rangeHint(hasDay: boolean, range: CustomRange | null): string {
  if (range !== null) return `${formatCustomRange(range)}, in your local time.`;

  return hasDay ? "The end must be after the start." : "Pick a day, or a start and end day.";
}
