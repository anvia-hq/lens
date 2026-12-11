import { toast } from "@lens/ui/components/toast";
import { afterEach, describe, expect, it, vi } from "vitest";
import { notify, slugify } from "../modules/projects/utils";
import { shortId } from "./format";

describe("web formatting utilities", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shortens identifiers while retaining both ends", () => {
    expect(shortId("1234567890abcdef")).toBe("123456…cdef");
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
