import { describe, expect, it } from "vitest";
import { hasManageAccess } from "./access";

describe("hasManageAccess", () => {
  it.each([
    ["owner", true],
    ["admin", true],
    ["member", false],
  ])("returns the right answer for a %s", (role, expected) => {
    expect(hasManageAccess(role)).toBe(expected);
  });
});
