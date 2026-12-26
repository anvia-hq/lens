import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { isPgUniqueViolation } from "../src/utils/pg-errors.js";

const driverError = (code: string) => Object.assign(new Error("driver error"), { code });

describe("isPgUniqueViolation", () => {
  it("recognizes the driver error inside a Drizzle query error", () => {
    expect(isPgUniqueViolation(new DrizzleQueryError("insert", [], driverError("23505")))).toBe(
      true,
    );
  });

  it("recognizes a bare driver error", () => {
    expect(isPgUniqueViolation(driverError("23505"))).toBe(true);
  });

  it("ignores other database errors and values without a code", () => {
    expect(isPgUniqueViolation(new DrizzleQueryError("insert", [], driverError("23503")))).toBe(
      false,
    );
    expect(isPgUniqueViolation(new Error("other"))).toBe(false);
    expect(isPgUniqueViolation(undefined)).toBe(false);
  });

  it("stops on a circular cause", () => {
    const error = new Error("loop");
    error.cause = error;
    expect(isPgUniqueViolation(error)).toBe(false);
  });
});
