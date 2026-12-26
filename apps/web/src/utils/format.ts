import type { MetricsRangePreset } from "@lens/contracts";

const standardNumberFormat = new Intl.NumberFormat("en", { notation: "standard" });
const compactNumberFormat = new Intl.NumberFormat("en", { notation: "compact" });
const decimalOneFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const decimalZeroFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
const compactAxisFormat = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const smallUsdFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 4,
  maximumFractionDigits: 6,
});
const standardUsdFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

export function formatNumber(value?: number) {
  return value === undefined
    ? "—"
    : (value > 99_999 ? compactNumberFormat : standardNumberFormat).format(value);
}

export function formatDecimal(value?: number) {
  return value === undefined
    ? "—"
    : (value < 10 ? decimalOneFormat : decimalZeroFormat).format(value);
}

export function formatCompactAxis(value: number | string) {
  return compactAxisFormat.format(Number(value));
}

export function formatMetricTimestamp(value: string, range: MetricsRangePreset, detailed: boolean) {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) return value;

  if (detailed) {
    return date.toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return range === "24h"
    ? date.toLocaleTimeString([], { hour: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function formatPercent(value?: number) {
  return value === undefined ? "—" : `${(value * 100).toFixed(1)}%`;
}

export function formatDuration(value?: number) {
  if (value === undefined) return "—";

  if (value < 1) return `${Math.round(value * 1_000)}µs`;

  if (value < 1_000) return `${Math.round(value)}ms`;

  return `${(value / 1_000).toFixed(2)}s`;
}

export function formatListDuration(value?: number) {
  if (value === undefined || value < 60_000) return formatDuration(value);

  const totalSeconds = Math.floor(value / 1_000);

  if (totalSeconds < 3_600) {
    return `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`;
  }

  return `${Math.floor(totalSeconds / 3_600)}h ${Math.floor((totalSeconds % 3_600) / 60)}m`;
}

export function formatCost(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";

  if (value > 0 && value < 0.0001) return "<$0.0001";

  return (value < 0.01 ? smallUsdFormat : standardUsdFormat).format(value);
}

export function shortId(value: string) {
  return value.length > 12 ? `${value.slice(0, 6)}…${value.slice(-4)}` : value;
}

export function relativeTime(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 1_000));

  if (seconds < 60) return `${seconds}s ago`;

  if (seconds < 3_600) return `${Math.floor(seconds / 60)}m ago`;

  if (seconds < 86_400) return `${Math.floor(seconds / 3_600)}h ago`;

  return `${Math.floor(seconds / 86_400)}d ago`;
}

export function formatTimestamp(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : value;
}
