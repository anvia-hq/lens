// @vitest-environment happy-dom

import { beforeEach, describe, expect, it } from "vitest";
import {
  readStoredLayout,
  readStoredTraceView,
  writeStoredLayout,
  writeStoredTraceView,
} from "./trace-detail";

beforeEach(() => window.localStorage.clear());

describe("stored trace view", () => {
  it("defaults to trajectory and remembers an explicit choice", () => {
    expect(readStoredTraceView()).toBe("trajectory");
    writeStoredTraceView("timeline");
    expect(readStoredTraceView()).toBe("timeline");
    expect(window.localStorage.getItem("lens:ui:trace-view")).toBe(JSON.stringify("timeline"));
  });

  it("ignores an unknown stored view", () => {
    window.localStorage.setItem("lens:ui:trace-view", JSON.stringify("pie-chart"));
    expect(readStoredTraceView()).toBe("trajectory");
  });
});

describe("stored view layout", () => {
  it("round-trips the two panel widths through the shared namespace", () => {
    writeStoredLayout({ "trace-navigation": 40, "trace-data": 60 });
    expect(readStoredLayout()).toEqual({ "trace-navigation": 40, "trace-data": 60 });
    expect(window.localStorage.getItem("lens:ui:trace-detail-layout")).not.toBeNull();
  });

  it("adopts a layout saved under the pre-namespace key", () => {
    window.localStorage.setItem(
      "lens-trace-detail-layout-v1",
      JSON.stringify({ "trace-navigation": 33, "trace-data": 67 }),
    );
    expect(readStoredLayout()).toEqual({ "trace-navigation": 33, "trace-data": 67 });
  });

  it("rejects a layout missing a panel", () => {
    window.localStorage.setItem(
      "lens:ui:trace-detail-layout",
      JSON.stringify({ "trace-data": 60 }),
    );
    expect(readStoredLayout()).toBeUndefined();
  });
});
