import { toast } from "@lens/ui/components/toast";
import { afterEach, describe, expect, it, vi } from "vitest";
import { notify, slugify } from "../modules/projects/utils";
import {
  formatCost,
  formatDuration,
  formatListDuration,
  formatNumber,
  formatTimestamp,
  shortId,
} from "./format";

describe("web formatting utilities", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shortens identifiers while retaining both ends", () => {
    expect(shortId("1234567890abcdef")).toBe("123456…cdef");
  });

  it("keeps short identifiers whole", () => {
    expect(shortId("session-1")).toBe("session-1");
  });

  it("formats missing and boundary values", () => {
    expect(formatNumber()).toBe("—");
    expect(formatNumber(99_999)).toBe("99,999");
    expect(formatNumber(100_000)).toBe("100K");
    expect(formatCost(null)).toBe("—");
    expect(formatCost(0.00001)).toBe("<$0.0001");
    expect(formatCost(1.5)).toBe("$1.50");
    expect(formatDuration(0.5)).toBe("500µs");
    expect(formatDuration(61_000)).toBe("61.00s");
    expect(formatListDuration(61_000)).toBe("1m 1s");
    expect(formatTimestamp("not a date")).toBe("not a date");
  });

  it("normalizes project names into URL-safe slugs", () => {
    expect(slugify("  Support & Success!  ")).toBe("support-success");
  });

  it.each([
    [undefined, "success", "low"],
    ["error", "error", "high"],
    ["info", "info", "low"],
  ] as const)(
    "sends %s notifications with the expected priority",
    (type, expectedType, priority) => {
      const addSpy = vi.spyOn(toast, "add").mockImplementation(() => "");
      notify("Saved", type);
      expect(addSpy).toHaveBeenCalledWith({ title: "Saved", type: expectedType, priority });
    },
  );
});
