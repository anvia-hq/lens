import type { MetricsRangePreset } from "@lens/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRangeFallbackOverrides, useProjectRangeFallback } from "./use-project-range-fallback";

const EIGHT_DAYS_AGO = new Date(Date.now() - 8 * 86_400_000).toISOString();
const TWO_MINUTES_AGO = new Date(Date.now() - 120_000).toISOString();

function createWrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe("useProjectRangeFallback", () => {
  let client: QueryClient;

  beforeEach(() => {
    resetRangeFallbackOverrides();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  afterEach(() => {
    cleanup();
    client.clear();
    vi.restoreAllMocks();
  });

  it("auto-expands 24h to 30d when 24h has no traces and last event was 8 days ago", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          current: { traces: 0 },
          lastEventAt: EIGHT_DAYS_AGO,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const onAutoExpand = vi.fn();

    const { result } = renderHook(
      () =>
        useProjectRangeFallback({
          scope: "traces",
          projectId: "proj-stale",
          range: "24h",
          isLoading: false,
          isEmpty: true,
          hasActiveFilters: false,
          onAutoExpand,
        }),
      { wrapper: createWrapper(client) },
    );

    await waitFor(() => expect(onAutoExpand).toHaveBeenCalledWith("30d"));
    expect(result.current.autoExpandedFrom).toBe("24h");
  });

  it("does not auto-expand while placeholder data is loading or when project is active in 24h", async () => {
    client.setQueryData(["metrics", "proj-active", "24h"], {
      current: { traces: 12 },
      lastEventAt: TWO_MINUTES_AGO,
    });
    const onAutoExpand = vi.fn();

    renderHook(
      () =>
        useProjectRangeFallback({
          scope: "threads",
          projectId: "proj-active",
          range: "24h",
          isLoading: false,
          isEmpty: true,
          hasActiveFilters: false,
          onAutoExpand,
        }),
      { wrapper: createWrapper(client) },
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(onAutoExpand).not.toHaveBeenCalled();
  });

  it("never widens an explicit period", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const onAutoExpand = vi.fn();

    renderHook(
      () =>
        useProjectRangeFallback({
          scope: "traces",
          projectId: "proj-custom",
          range: null,
          isLoading: false,
          isEmpty: true,
          hasActiveFilters: false,
          onAutoExpand,
        }),
      { wrapper: createWrapper(client) },
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(onAutoExpand).not.toHaveBeenCalled();
  });

  it("remembers manual range overrides across unmount and remount", async () => {
    client.setQueryData(["metrics", "proj-manual", "24h"], {
      current: { traces: 0 },
      lastEventAt: EIGHT_DAYS_AGO,
    });
    const onAutoExpand = vi.fn();

    const first = renderHook(
      ({ range }: { range: MetricsRangePreset }) =>
        useProjectRangeFallback({
          scope: "traces",
          projectId: "proj-manual",
          range,
          isLoading: false,
          isEmpty: true,
          hasActiveFilters: false,
          onAutoExpand,
        }),
      { initialProps: { range: "24h" as MetricsRangePreset }, wrapper: createWrapper(client) },
    );

    await waitFor(() => expect(onAutoExpand).toHaveBeenCalledTimes(1));
    act(() => first.result.current.markManualRangeChange());
    first.unmount();

    onAutoExpand.mockClear();
    renderHook(
      () =>
        useProjectRangeFallback({
          scope: "traces",
          projectId: "proj-manual",
          range: "24h",
          isLoading: false,
          isEmpty: true,
          hasActiveFilters: false,
          onAutoExpand,
        }),
      { wrapper: createWrapper(client) },
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(onAutoExpand).not.toHaveBeenCalled();
  });
});
