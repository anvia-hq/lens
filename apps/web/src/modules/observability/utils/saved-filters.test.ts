// @vitest-environment happy-dom

import { isRedirect } from "@tanstack/react-router";
import { beforeEach, describe, expect, it } from "vitest";
import {
  pickSavedFilters,
  pickTablePreferences,
  readSavedFilters,
  readSavedTablePreferences,
  restoreSavedFilters,
  writeSavedFilters,
} from "./saved-filters";

const beforeLoad = restoreSavedFilters("traces", "/$projectId/traces");
const params = { projectId: "p1" };
const columns = ["startedAt", "trace"];
const tableDefaults = { columns, pageSize: 50, sort: "startedAt", order: "desc" };

describe("saved filters", () => {
  beforeEach(() => window.localStorage.clear());

  it("drops pagination, drill-down ids, display preferences and undefined values", () => {
    expect(
      pickSavedFilters({
        range: "7d",
        page: 3,
        traceId: "t",
        search: undefined,
        models: ["a"],
        columns: ["trace"],
        pageSize: 100,
        sort: "durationMs",
        order: "asc",
      }),
    ).toEqual({ range: "7d", models: ["a"] });
  });

  it("picks only the display preferences into their own blob", () => {
    expect(pickTablePreferences({ range: "7d", ...tableDefaults })).toEqual(tableDefaults);
  });

  it("keeps filters separate per project and page", () => {
    writeSavedFilters("p1", "traces", { range: "7d" });
    expect(readSavedFilters("p1", "traces")).toEqual({ range: "7d" });
    expect(readSavedFilters("p2", "traces")).toBeUndefined();
    expect(readSavedFilters("p1", "runs")).toBeUndefined();
  });

  it("ignores corrupt storage", () => {
    window.localStorage.setItem("lens:filters:v1:p1:traces", "{nope");
    expect(readSavedFilters("p1", "traces")).toBeUndefined();
  });

  it("redirects a bare visit to the saved filters", () => {
    writeSavedFilters("p1", "traces", { range: "30d", models: ["gpt-4.1"] });
    let thrown: unknown;
    try {
      beforeLoad({ params, search: { range: "24h" }, location: { searchStr: "" }, cause: "enter" });
    } catch (error) {
      thrown = error;
    }
    expect(isRedirect(thrown)).toBe(true);
    expect((thrown as { options: { search: unknown } }).options.search).toEqual({
      range: "30d",
      models: ["gpt-4.1"],
    });
  });

  it("respects an explicit search and saves it", () => {
    writeSavedFilters("p1", "traces", { range: "30d" });
    beforeLoad({
      params,
      search: { range: "7d", page: 2 },
      location: { searchStr: "?range=7d&page=2" },
      cause: "enter",
    });
    expect(readSavedFilters("p1", "traces")).toEqual({ range: "7d" });
  });

  it("re-applies saved columns over a link that passes explicit filters", () => {
    writeSavedFilters("p1", "traces", { range: "30d" });
    beforeLoad({
      params,
      search: { range: "24h", ...tableDefaults },
      location: { searchStr: "?range=24h&columns=startedAt&columns=trace" },
      cause: "enter",
    });
    // No redirect: the incoming search already matches what was saved.
    expect(readSavedTablePreferences("p1", "traces")).toEqual(tableDefaults);

    let thrown: unknown;
    try {
      beforeLoad({
        params,
        search: {
          range: "24h",
          columns: ["startedAt", "trace", "status"],
          pageSize: 25,
          sort: "durationMs",
          order: "asc",
        },
        location: { searchStr: "?range=24h" },
        cause: "enter",
      });
    } catch (error) {
      thrown = error;
    }
    expect(isRedirect(thrown)).toBe(true);
    const redirected = (thrown as { options: { search: Record<string, unknown> } }).options.search;
    expect(redirected).toEqual({ range: "24h", ...tableDefaults });
  });

  it("restores filters and display preferences together on a bare visit", () => {
    writeSavedFilters("p1", "traces", { range: "7d" });
    beforeLoad({
      params,
      search: { range: "7d", ...tableDefaults },
      location: { searchStr: "?range=7d" },
      cause: "enter",
    });
    let thrown: unknown;
    try {
      beforeLoad({ params, search: { range: "24h" }, location: { searchStr: "" }, cause: "enter" });
    } catch (error) {
      thrown = error;
    }
    expect((thrown as { options: { search: unknown } }).options.search).toEqual({
      range: "7d",
      ...tableDefaults,
    });
  });

  it("saves in-page changes, including a cleared bare search", () => {
    writeSavedFilters("p1", "traces", { range: "30d" });
    beforeLoad({ params, search: { range: "24h" }, location: { searchStr: "" }, cause: "stay" });
    expect(readSavedFilters("p1", "traces")).toEqual({ range: "24h" });
  });

  it("never reads or writes on preload", () => {
    writeSavedFilters("p1", "traces", { range: "30d" });
    beforeLoad({
      params,
      search: { range: "7d" },
      location: { searchStr: "?x" },
      cause: "preload",
    });
    beforeLoad({ params, search: { range: "7d" }, location: { searchStr: "" }, cause: "preload" });
    expect(readSavedFilters("p1", "traces")).toEqual({ range: "30d" });
  });
});
