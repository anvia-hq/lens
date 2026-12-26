import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useRowSelection } from "./use-row-selection";

describe("useRowSelection", () => {
  it("adds, ignores duplicates, removes and clears", () => {
    const { result } = renderHook(() => useRowSelection());

    act(() => result.current.toggle("a", true));
    act(() => result.current.toggle("a", true));
    act(() => result.current.toggleVisible(["b", "c"], true));
    expect(result.current.selectedIds).toEqual(["a", "b", "c"]);

    act(() => result.current.toggle("b", false));
    expect(result.current.selectedIds).toEqual(["a", "c"]);

    act(() => result.current.clear());
    expect(result.current.selectedIds).toEqual([]);
  });

  it("stops at 100 rows", () => {
    const { result } = renderHook(() => useRowSelection());
    const ids = Array.from({ length: 120 }, (_, index) => `row-${index}`);

    act(() => result.current.toggleVisible(ids, true));
    act(() => result.current.toggle("one-more", true));

    expect(result.current.selectedIds).toEqual(ids.slice(0, 100));
  });
});
