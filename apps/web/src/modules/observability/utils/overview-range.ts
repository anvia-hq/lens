import type { MetricsRangePreset } from "@lens/contracts";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export function suggestOverviewRange(
  currentRange: MetricsRangePreset,
  lastEventAt: string | null,
  nowMs = Date.now(),
): MetricsRangePreset | null {
  if (lastEventAt === null || currentRange === "30d") return null;

  const lastEventMs = Date.parse(lastEventAt);

  if (!Number.isFinite(lastEventMs)) return null;

  const ageMs = Math.max(0, nowMs - lastEventMs);

  if (currentRange === "24h") {
    if (ageMs <= 7 * DAY_MS) return "7d";

    if (ageMs <= 30 * DAY_MS) return "30d";

    return null;
  }

  if (ageMs <= 30 * DAY_MS) return "30d";

  return null;
}

export function isOlderThanOverviewWindow(lastEventAt: string | null, nowMs = Date.now()): boolean {
  if (lastEventAt === null) return false;

  const lastEventMs = Date.parse(lastEventAt);

  if (!Number.isFinite(lastEventMs)) return false;

  return Math.max(0, nowMs - lastEventMs) > 30 * DAY_MS;
}

export function formatRelativeAge(iso: string, nowMs = Date.now()): string {
  const timestamp = Date.parse(iso);

  if (!Number.isFinite(timestamp)) return "recently";

  const diffMs = Math.max(0, nowMs - timestamp);

  if (diffMs < 60_000) return "just now";

  const minutes = Math.floor(diffMs / 60_000);

  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `${hours}h ago`;

  return `${Math.floor(hours / 24)}d ago`;
}

export function formatShortEventDate(iso: string): string | null {
  const timestamp = Date.parse(iso);

  if (!Number.isFinite(timestamp)) return null;

  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
