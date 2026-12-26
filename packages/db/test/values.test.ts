import { describe, expect, it } from "vitest";
import { isoTime, nullableNumeric, numeric, parseJsonObject } from "../src/values.js";

describe("ClickHouse row values", () => {
  it("reads numbers and falls back for missing or invalid ones", () => {
    expect(numeric("12.5")).toBe(12.5);
    expect(numeric(undefined)).toBe(0);
    expect(numeric("nope")).toBe(0);
    expect(nullableNumeric("0")).toBe(0);
    expect(nullableNumeric("")).toBeNull();
    expect(nullableNumeric("nope")).toBeNull();
  });

  it("converts ClickHouse times to ISO and keeps values it cannot read", () => {
    expect(isoTime("2026-08-05 01:02:03.004")).toBe("2026-08-05T01:02:03.004Z");
    expect(isoTime("2026-08-05T01:02:03.004Z")).toBe("2026-08-05T01:02:03.004Z");
    expect(isoTime("unknown")).toBe("unknown");
  });

  it("only accepts JSON objects", () => {
    expect(parseJsonObject('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonObject("[1]")).toEqual({});
    expect(parseJsonObject("{")).toEqual({});
  });
});
