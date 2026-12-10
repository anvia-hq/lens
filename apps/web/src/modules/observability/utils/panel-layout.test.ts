// @vitest-environment happy-dom

import { beforeEach, describe, expect, it } from "vitest";
import { readStoredValue } from "@lens/ui/hooks/use-stored-state";
import { persistedPanelLayout, readStoredPanelLayout } from "./panel-layout";

const panels = ["filters", "results"] as const;

beforeEach(() => window.localStorage.clear());

describe("panel layout persistence", () => {
  it("writes only ids it knows about, and only for user drags", () => {
    const layout = persistedPanelLayout("split", panels);
    layout.onLayoutChanged({ filters: 30, results: 70, stale: 12 }, { isUserInteraction: true });
    expect(readStoredPanelLayout("split", panels)).toEqual({ filters: 30, results: 70 });

    layout.onLayoutChanged({ filters: 40, results: 60 }, { isUserInteraction: false });
    expect(readStoredPanelLayout("split", panels)).toEqual({ filters: 30, results: 70 });
  });

  it("prefers the requested layout over a constraint-clamped one", () => {
    const layout = persistedPanelLayout("split", panels);
    layout.onLayoutChanged(
      { filters: 12, results: 88 },
      { isUserInteraction: true, requestedLayout: { filters: 28, results: 72 } },
    );
    expect(readStoredPanelLayout("split", panels)).toEqual({ filters: 28, results: 72 });
  });

  it("ignores a stored layout that is missing a panel added later", () => {
    window.localStorage.setItem("lens:ui:split", JSON.stringify({ filters: 30 }));
    expect(readStoredPanelLayout("split", panels)).toBeUndefined();
    expect(readStoredValue("split", undefined, (value) => value !== undefined)).toEqual({
      filters: 30,
    });
  });

  it("treats a corrupt entry as absent", () => {
    window.localStorage.setItem("lens:ui:split", "{nope");
    expect(readStoredPanelLayout("split", panels)).toBeUndefined();
  });
});
