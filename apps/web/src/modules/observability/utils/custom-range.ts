import type { MetricsRangePreset } from "@lens/contracts";
import type { TimeRange } from "../types";

export type CustomRange = { from: string; to: string };

export type CustomRangeDraft = {
  days: { from: Date | undefined; to?: Date | undefined };
  fromTime: string;
  toTime: string;
};

export function customRange(value: Partial<TimeRange>): CustomRange | null {
  return value.from !== undefined && value.to !== undefined
    ? { from: value.from, to: value.to }
    : null;
}

export function activePreset(value: TimeRange): MetricsRangePreset | null {
  return customRange(value) === null ? value.range : null;
}

export function timeRangeKey(value: TimeRange): string {
  const custom = customRange(value);
  return custom === null ? value.range : `${custom.from}/${custom.to}`;
}

export function changesTimeRange(changes: Partial<TimeRange>): boolean {
  return changes.range !== undefined || customRange(changes) !== null;
}

export function applyTimeRange<T extends Partial<TimeRange>>(changes: T): T {
  return changes.range === undefined ? changes : { ...changes, from: undefined, to: undefined };
}

export function parseCustomRange(search: Record<string, unknown>): Partial<CustomRange> {
  const from = parseDate(search.from);
  const to = parseDate(search.to);
  return from !== undefined && to !== undefined && from < to
    ? { from: from.toISOString(), to: to.toISOString() }
    : { from: undefined, to: undefined };
}

export function draftFromCustomRange(range: CustomRange | null): CustomRangeDraft {
  if (range === null) return { days: { from: undefined }, fromTime: "00:00", toTime: "23:59" };

  const from = new Date(range.from);
  const to = new Date(range.to);
  return { days: { from, to }, fromTime: timeOfDay(from), toTime: timeOfDay(to) };
}

export function customRangeFromDraft(draft: CustomRangeDraft): CustomRange | null {
  const { from: firstDay, to: lastDay = firstDay } = draft.days;

  if (firstDay === undefined || lastDay === undefined) return null;

  const from = atTime(firstDay, draft.fromTime);
  const to = atTime(lastDay, draft.toTime);

  if (from === null || to === null) return null;

  to.setSeconds(59, 999);
  return from < to ? { from: from.toISOString(), to: to.toISOString() } : null;
}

export function formatCustomRange(range: CustomRange): string {
  const from = new Date(range.from);
  const to = new Date(range.to);
  const thisYear = new Date().getFullYear();
  const showYear = from.getFullYear() !== thisYear || to.getFullYear() !== thisYear;
  const day = (date: Date) =>
    date.toLocaleDateString([], {
      month: "short",
      day: "numeric",
      year: showYear ? "numeric" : undefined,
    });
  const time = (date: Date) => date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const start = `${day(from)}, ${time(from)}`;
  return from.toDateString() === to.toDateString()
    ? `${start} – ${time(to)}`
    : `${start} – ${day(to)}, ${time(to)}`;
}

function parseDate(value: unknown): Date | undefined {
  if (typeof value !== "string") return undefined;

  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : undefined;
}

function atTime(day: Date, time: string): Date | null {
  const match = /^(\d{2}):(\d{2})/.exec(time);

  if (match === null) return null;

  return new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    Number(match[1]),
    Number(match[2]),
  );
}

function timeOfDay(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
