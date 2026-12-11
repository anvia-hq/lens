import { writeStoredValue } from "@lens/ui/hooks/use-stored-state";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { validateUserDetailSearch } from "./$userId";

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  window.localStorage.clear();
});

describe("validateUserDetailSearch", () => {
  it("restores persisted tab and pageSize when omitted from URL search params", () => {
    writeStoredValue("user-detail-tab", "sessions");
    writeStoredValue("user-detail-page-size", 100);

    expect(validateUserDetailSearch({ range: "7d", page: 1, order: "desc" })).toEqual({
      range: "7d",
      tab: "sessions",
      page: 1,
      pageSize: 100,
      sort: "startedAt",
      order: "desc",
    });
  });

  it("lets explicit URL search params override persisted tab and pageSize", () => {
    writeStoredValue("user-detail-tab", "sessions");
    writeStoredValue("user-detail-page-size", 100);

    expect(validateUserDetailSearch({ tab: "traces", pageSize: 25 })).toEqual({
      range: "all",
      tab: "traces",
      page: 1,
      pageSize: 25,
      sort: "startedAt",
      order: "desc",
    });
  });

  it("falls back to defaults when stored values are invalid", () => {
    window.localStorage.setItem("lens:ui:user-detail-tab", JSON.stringify("invalid"));
    window.localStorage.setItem("lens:ui:user-detail-page-size", JSON.stringify(999));

    expect(validateUserDetailSearch({})).toEqual({
      range: "all",
      tab: "traces",
      page: 1,
      pageSize: 50,
      sort: "startedAt",
      order: "desc",
    });
  });
});
