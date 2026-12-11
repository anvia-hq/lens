import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearStoredValues,
  isBoolean,
  isOneOf,
  isStringArray,
  readStoredValue,
  storageKey,
  useStoredState,
} from "./use-stored-state";

type StoredState<T> = [T, (next: T | ((current: T) => T)) => void, () => void];

function renderStoredState<T>(
  key: string,
  fallback: T,
  isValid: (value: unknown) => value is T,
): { result: { current: StoredState<T> }; cleanup: () => void } {
  const container = document.createElement("div");
  document.body.append(container);
  const root: Root = createRoot(container);
  const captured: { current?: StoredState<T> } = {};
  function Probe() {
    captured.current = useStoredState(key, fallback, isValid);
    return null;
  }

  act(() => root.render(<Probe />));
  return {
    get result() {
      return captured as { current: StoredState<T> };
    },
    cleanup: () => act(() => root.unmount()),
  };
}

let renders: Array<{ cleanup: () => void }> = [];

function mount<T>(key: string, fallback: T, isValid: (value: unknown) => value is T) {
  const rendered = renderStoredState(key, fallback, isValid);
  renders.push(rendered);
  return rendered;
}

beforeEach(() => {
  window.localStorage.clear();
  renders = [];
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const rendered of renders) rendered.cleanup();
  document.body.replaceChildren();
});

describe("useStoredState", () => {
  it("starts from the default, then persists updates across remounts", () => {
    const first = mount("panel", false, isBoolean);
    expect(first.result.current[0]).toBe(false);
    act(() => first.result.current[1](true));
    expect(first.result.current[0]).toBe(true);
    first.cleanup();

    const second = mount("panel", false, isBoolean);
    expect(second.result.current[0]).toBe(true);
  });

  it("reads the stored value on the very first render", () => {
    window.localStorage.setItem(storageKey("sections"), JSON.stringify(["model"]));
    const rendered = mount("sections", ["status"], isStringArray);
    expect(rendered.result.current[0]).toEqual(["model"]);
  });

  it("falls back when the stored value is corrupt or the wrong shape", () => {
    window.localStorage.setItem(storageKey("panel"), "{nope");
    expect(mount("panel", false, isBoolean).result.current[0]).toBe(false);
    window.localStorage.setItem(storageKey("sections"), JSON.stringify([1, 2]));
    expect(mount("sections", ["status"], isStringArray).result.current[0]).toEqual(["status"]);
  });

  it("supports functional updates that see the current value", () => {
    const rendered = mount<string[]>("sections", [], isStringArray);
    act(() => rendered.result.current[1]((current) => [...current, "status"]));
    act(() => rendered.result.current[1]((current) => [...current, "model"]));
    expect(rendered.result.current[0]).toEqual(["status", "model"]);
    expect(readStoredValue("sections", [], isStringArray)).toEqual(["status", "model"]);
  });

  it("reset restores the default and clears the entry", () => {
    const rendered = mount("panel", false, isBoolean);
    act(() => rendered.result.current[1](true));
    act(() => rendered.result.current[2]());
    expect(rendered.result.current[0]).toBe(false);
    expect(window.localStorage.getItem(storageKey("panel"))).toBeNull();
  });

  it("follows a change made in another tab", () => {
    const rendered = mount("panel", false, isBoolean);
    act(() => {
      window.localStorage.setItem(storageKey("panel"), JSON.stringify(true));
      window.dispatchEvent(
        new StorageEvent("storage", { key: storageKey("panel"), newValue: JSON.stringify(true) }),
      );
    });
    expect(rendered.result.current[0]).toBe(true);

    act(() => {
      window.localStorage.removeItem(storageKey("panel"));
      window.dispatchEvent(
        new StorageEvent("storage", { key: storageKey("panel"), newValue: null }),
      );
    });
    expect(rendered.result.current[0]).toBe(false);
  });

  it("ignores changes to other keys", () => {
    const rendered = mount("panel", false, isBoolean);
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: storageKey("other"), newValue: JSON.stringify(true) }),
      );
    });
    expect(rendered.result.current[0]).toBe(false);
  });

  it("does not re-register the storage listener when isValid is a fresh inline function", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const container = document.createElement("div");
    document.body.append(container);
    const root: Root = createRoot(container);
    renders.push({ cleanup: () => act(() => root.unmount()) });
    const captured: { current?: StoredState<"a" | "b"> } = {};

    function Probe({ tick }: { tick: number }) {
      captured.current = useStoredState(
        "tab",
        "a",
        (value: unknown): value is "a" | "b" => value === "a" || value === "b",
      );
      return <span>{tick}</span>;
    }

    act(() => root.render(<Probe tick={1} />));
    const storageCallsAfterMount = addSpy.mock.calls.filter(
      ([event]) => event === "storage",
    ).length;
    expect(storageCallsAfterMount).toBe(1);

    act(() => root.render(<Probe tick={2} />));
    act(() => root.render(<Probe tick={3} />));
    const storageCallsAfterRerender = addSpy.mock.calls.filter(
      ([event]) => event === "storage",
    ).length;
    expect(storageCallsAfterRerender).toBe(1);

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: storageKey("tab"), newValue: JSON.stringify("b") }),
      );
    });
    expect(captured.current?.[0]).toBe("b");
  });
});

describe("storage helpers", () => {
  it("validates closed literal sets", () => {
    const isMode = isOneOf(["tree", "graph"] as const);
    expect(isMode("tree")).toBe(true);
    expect(isMode("list")).toBe(false);
    expect(isMode(3)).toBe(false);
  });

  it("clears only its own namespace", () => {
    window.localStorage.setItem(storageKey("a"), "true");
    window.localStorage.setItem("foreign", "keep");
    clearStoredValues();
    expect(window.localStorage.getItem(storageKey("a"))).toBeNull();
    expect(window.localStorage.getItem("foreign")).toBe("keep");
  });
});
