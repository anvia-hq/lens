import type { ProjectInsights } from "@lens/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithRouter } from "../../../testing/render-with-router";
import type { InsightsState } from "../hooks/use-insights";
import { InsightsView } from "./insights-view";

afterEach(cleanup);

function makeState(overrides: Partial<InsightsState> = {}): InsightsState {
  const value: ProjectInsights = {
    range: {
      preset: "24h",
      from: "2026-12-10T12:00:00.000Z",
      to: "2026-12-11T12:00:00.000Z",
      previousFrom: "2026-12-09T12:00:00.000Z",
      previousTo: "2026-12-10T12:00:00.000Z",
    },
    scannedTraces: 0,
    scannedSpans: 0,
    summary: { total: 1, high: 1, medium: 0, low: 0, affectedTraces: 0 },
    items: [
      {
        id: "eval_regression:abc123",
        category: "eval_regression",
        severity: "high",
        title: "Recurring accuracy failures in offline-suite",
        summary: "4 of 10 evaluations (40%) failed for accuracy.",
        recommendation: "Review failing cases.",
        affectedTraces: 0,
        totalOccurrences: 4,
        trafficShare: 0,
        metricLabel: "40% fail rate",
        serviceName: null,
        toolName: null,
        model: null,
        suiteName: "offline-suite",
        firstSeenAt: "2026-12-11T08:00:00.000Z",
        lastSeenAt: "2026-12-11T11:00:00.000Z",
        sampleTraces: [],
      },
    ],
    lastEventAt: null,
  };

  return {
    autoExpandedFrom: null,
    categoryFilter: "all",
    filteredItems: value.items,
    insights: {
      data: value,
      isLoading: false,
      isError: false,
      error: null,
    } as InsightsState["insights"],
    project: {
      id: "project-1",
      teamId: "team-1",
      name: "Production Agents",
      slug: "production-agents",
      state: "active",
      settings: { retentionDays: 30 },
      createdAt: "2026-08-05T00:00:00.000Z",
      updatedAt: "2026-08-05T00:00:00.000Z",
      role: "owner",
    },
    range: "24h",
    refreshInterval: "5s",
    setCategoryFilter: vi.fn(),
    setRange: vi.fn(),
    setRefreshInterval: vi.fn(),
    setSeverityFilter: vi.fn(),
    severityFilter: "all",
    value,
    ...overrides,
  };
}

function renderInsights(state: InsightsState) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <InsightsView state={state} />
    </QueryClientProvider>,
  );
}

describe("InsightsView", () => {
  it("renders eval regression insights even when scannedTraces is 0", async () => {
    await renderInsights(makeState());

    expect(screen.getByText("Recurring accuracy failures in offline-suite")).toBeTruthy();
    expect(screen.queryByText("Waiting for your first trace")).toBeNull();
  });

  it("offers range expansion when 24h is empty but lastEventAt is 8 days ago", async () => {
    const setRange = vi.fn();
    const emptyValue: ProjectInsights = {
      ...makeState().value!,
      scannedTraces: 0,
      scannedSpans: 0,
      summary: { total: 0, high: 0, medium: 0, low: 0, affectedTraces: 0 },
      items: [],
      lastEventAt: new Date(Date.now() - 8 * 86_400_000).toISOString(),
    };

    await renderInsights(
      makeState({
        value: emptyValue,
        filteredItems: [],
        setRange,
      }),
    );

    const expandButton = screen.getByRole("button", { name: "Show last 30d" });
    fireEvent.click(expandButton);
    expect(setRange).toHaveBeenCalledWith("30d");
  });
});
