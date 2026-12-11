import type { Metrics } from "@lens/contracts";
import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithRouter } from "../../../testing/render-with-router";
import type { ProjectWithRole } from "../types";
import { ProjectTraceCard } from "./project-trace-card";

afterEach(cleanup);

const project: ProjectWithRole = {
  id: "project-1",
  teamId: "team-1",
  name: "Legacy Support Bot",
  slug: "legacy-support-bot",
  state: "active",
  settings: { retentionDays: 30 },
  createdAt: "2026-08-05T00:00:00.000Z",
  updatedAt: "2026-08-05T00:00:00.000Z",
  role: "owner",
};

function makeMetrics(overrides: Partial<Metrics> = {}): Metrics {
  return {
    range: {
      preset: "30d",
      bucket: "day",
      from: "2026-11-11T00:00:00.000Z",
      to: "2026-12-11T00:00:00.000Z",
      previousFrom: "2026-10-12T00:00:00.000Z",
      previousTo: "2026-11-11T00:00:00.000Z",
    },
    current: {
      traces: 10,
      spans: 30,
      generations: 10,
      errors: 2,
      errorRate: 0.2,
      inputTokens: 10_000,
      outputTokens: 2_000,
      totalTokens: 12_000,
      totalCost: 0.05,
      tokensPerGeneration: 1_200,
      generationDurationP50Ms: 700,
      generationDurationP95Ms: 1_400,
      activeModels: 2,
      activeUsers: 5,
      activeSessions: 4,
    },
    previous: {
      traces: 0,
      spans: 0,
      generations: 0,
      errors: 0,
      errorRate: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      totalCost: 0,
      tokensPerGeneration: 0,
      generationDurationP50Ms: 0,
      generationDurationP95Ms: 0,
      activeModels: 0,
      activeUsers: 0,
      activeSessions: 0,
    },
    series: [
      {
        timestamp: "2026-12-02T00:00:00.000Z",
        traces: 4,
        traceErrors: 1,
        generations: 4,
        inputTokens: 4_000,
        outputTokens: 800,
        generationDurationP50Ms: 650,
        generationDurationP95Ms: 1_200,
      },
      {
        timestamp: "2026-12-03T00:00:00.000Z",
        traces: 6,
        traceErrors: 1,
        generations: 6,
        inputTokens: 6_000,
        outputTokens: 1_200,
        generationDurationP50Ms: 700,
        generationDurationP95Ms: 1_400,
      },
    ],
    models: [],
    services: [],
    tools: [],
    topTokenTraces: [],
    recentErrors: [],
    lastEventAt: new Date(Date.now() - 8 * 86_400_000).toISOString(),
    ...overrides,
  };
}

describe("ProjectTraceCard", () => {
  it("renders fallback 30d metrics cleanly when 24h is empty", async () => {
    await renderWithRouter(
      <ProjectTraceCard
        project={project}
        metrics={{
          data: makeMetrics(),
          range: "30d",
          isFallback: true,
          isLoading: false,
          isError: false,
        }}
      />,
    );

    expect(screen.getByText("10")).toBeTruthy();
    expect(screen.getByText("traces · 30d")).toBeTruthy();
    expect(screen.getByText("30d spend")).toBeTruthy();
    expect(screen.getByText("8d ago")).toBeTruthy();
  });

  it("surfaces unavailable status when metrics fail to load", async () => {
    await renderWithRouter(
      <ProjectTraceCard
        project={project}
        metrics={{
          data: undefined,
          range: "24h",
          isFallback: false,
          isLoading: false,
          isError: true,
        }}
      />,
    );

    expect(screen.getByText("Unavailable")).toBeTruthy();
    expect(screen.getByText("Metrics unavailable")).toBeTruthy();
  });
});
