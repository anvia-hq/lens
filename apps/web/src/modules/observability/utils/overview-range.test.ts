import { describe, expect, it } from "vitest";
import { formatRelativeAge, suggestOverviewRange } from "./overview-range";

const NOW_MS = Date.parse("2026-12-11T12:00:00.000Z");

describe("suggestOverviewRange", () => {
  it("suggests 7d when 24h is empty and last event was 3 days ago", () => {
    expect(suggestOverviewRange("24h", "2026-12-08T12:00:00.000Z", NOW_MS)).toBe("7d");
  });

  it("suggests 30d when 24h is empty and last event was 8 days ago", () => {
    expect(suggestOverviewRange("24h", "2026-12-03T12:00:00.000Z", NOW_MS)).toBe("30d");
  });

  it("suggests 30d when 7d is empty and last event was 8 days ago", () => {
    expect(suggestOverviewRange("7d", "2026-12-03T12:00:00.000Z", NOW_MS)).toBe("30d");
  });

  it("returns null when last event is older than 30 days", () => {
    expect(suggestOverviewRange("24h", "2026-10-15T12:00:00.000Z", NOW_MS)).toBeNull();
    expect(suggestOverviewRange("7d", "2026-10-15T12:00:00.000Z", NOW_MS)).toBeNull();
  });

  it("returns null when already on 30d or when project has never received telemetry", () => {
    expect(suggestOverviewRange("30d", "2026-12-03T12:00:00.000Z", NOW_MS)).toBeNull();
    expect(suggestOverviewRange("24h", null, NOW_MS)).toBeNull();
  });
});

describe("formatRelativeAge", () => {
  it("formats sub-minute, minute, hour, and day ages", () => {
    expect(formatRelativeAge("2026-12-11T11:59:40.000Z", NOW_MS)).toBe("just now");
    expect(formatRelativeAge("2026-12-11T11:45:00.000Z", NOW_MS)).toBe("15m ago");
    expect(formatRelativeAge("2026-12-11T08:00:00.000Z", NOW_MS)).toBe("4h ago");
    expect(formatRelativeAge("2026-12-03T12:00:00.000Z", NOW_MS)).toBe("8d ago");
  });
});
