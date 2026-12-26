import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSearchDraft } from "./use-search-draft";

describe("useSearchDraft", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("applies only the last draft after typing stops", () => {
    const setFilters = vi.fn();
    const { result } = renderHook(() => useSearchDraft(undefined, setFilters));

    act(() => result.current[1]("che"));
    act(() => vi.advanceTimersByTime(200));
    act(() => result.current[1](" checkout "));
    act(() => vi.advanceTimersByTime(299));
    expect(setFilters).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(setFilters).toHaveBeenCalledExactlyOnceWith({ search: "checkout" });
  });

  it("follows the applied search and clears it when emptied", () => {
    const setFilters = vi.fn();
    const { result, rerender } = renderHook(({ search }) => useSearchDraft(search, setFilters), {
      initialProps: { search: "old" },
    });

    rerender({ search: "new" });
    expect(result.current[0]).toBe("new");

    act(() => result.current[1](""));
    act(() => vi.advanceTimersByTime(300));
    expect(setFilters).toHaveBeenCalledExactlyOnceWith({ search: undefined });
  });
});
