import { describe, expect, it } from "vitest";
import { requestTimeRange, validateTracesSearch } from "../utils";
import {
  activePreset,
  applyTimeRange,
  customRangeFromDraft,
  draftFromCustomRange,
  formatCustomRange,
  timeRangeKey,
} from "./custom-range";

const from = "2026-01-05T08:30:00.000Z";
const to = "2026-01-06T09:15:59.999Z";

describe("custom time range", () => {
  it("requests the exact period from the URL instead of the preset", () => {
    const search = validateTracesSearch({ range: "7d", from, to });

    expect(requestTimeRange(search)).toEqual({ from, to });
    expect(activePreset(search)).toBeNull();
    expect(timeRangeKey(search)).toBe(`${from}/${to}`);
  });

  it.each([{ from }, { to }, { from: to, to: from }, { from: "yesterday", to }, { from: 5, to }])(
    "falls back to the preset when the URL period is unusable (%o)",
    (period) => {
      const search = validateTracesSearch({ range: "7d", ...period });

      expect(search.from).toBeUndefined();
      expect(search.to).toBeUndefined();
      expect(activePreset(search)).toBe("7d");
    },
  );

  it("drops the period when a preset is chosen, and only then", () => {
    expect({ from, to, ...applyTimeRange({ range: "24h" }) }).toEqual({
      range: "24h",
      from: undefined,
      to: undefined,
    });
    expect({ from, to, ...applyTimeRange({}) }).toEqual({ from, to });
  });

  it("covers whole local days, including the last minute", () => {
    const day = new Date(2026, 0, 5);
    const range = customRangeFromDraft({ days: { from: day }, fromTime: "00:00", toTime: "23:59" });

    expect(range).toEqual({
      from: new Date(2026, 0, 5).toISOString(),
      to: new Date(new Date(2026, 0, 6).getTime() - 1).toISOString(),
    });
  });

  it("restores the picker from a period without changing it", () => {
    const range = { from, to };
    expect(customRangeFromDraft(draftFromCustomRange(range))).toEqual(range);
  });

  it("rejects an end before the start and a cleared time", () => {
    const days = { from: new Date(2026, 0, 5) };

    expect(customRangeFromDraft({ days, fromTime: "15:00", toTime: "14:00" })).toBeNull();
    expect(customRangeFromDraft({ days, fromTime: "", toTime: "14:00" })).toBeNull();
  });

  it("shows the day once when the period stays within it", () => {
    const label = formatCustomRange({
      from: new Date(2020, 11, 9, 14, 0).toISOString(),
      to: new Date(2020, 11, 9, 16, 30, 59, 999).toISOString(),
    });

    expect(label.match(/2020/g)).toHaveLength(1);
    expect(label).toMatch(/:00.* – .*:30/);
  });
});
