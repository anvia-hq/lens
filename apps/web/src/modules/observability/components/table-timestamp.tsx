import { WithTooltip } from "@lens/ui/components/with-tooltip";

export function TableTimestamp({ value }: { value: string }) {
  return (
    <WithTooltip description={value} label={formatFullTimestamp(value)} side="bottom">
      <span className="whitespace-nowrap text-xs">{formatTableTimestamp(value)}</span>
    </WithTooltip>
  );
}

export function formatTableTimestamp(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : value;
}

export function formatFullTimestamp(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString([], {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        timeZoneName: "short",
      })
    : value;
}
