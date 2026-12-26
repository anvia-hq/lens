import type { SessionDetail } from "@lens/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { extractSessionMessageText } from "../utils/session";
import { SessionConversation } from "./session-conversation";
import {
  formatCost,
  formatDuration,
  formatNumber,
  formatTimestamp,
  shortId,
} from "../../../utils/format";

afterEach(cleanup);

function renderWithRouter(ui: ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return render(<RouterContextProvider router={router}>{ui}</RouterContextProvider>);
}

describe("session conversation", () => {
  it("extracts the current user prompt and final assistant response", () => {
    expect(
      extractSessionMessageText(
        {
          chatHistory: [
            { role: "user", content: "Earlier question" },
            { role: "assistant", content: "Earlier answer" },
          ],
          prompt: { role: "user", content: "Current question" },
        },
        "user",
      ),
    ).toBe("Current question");
    expect(
      extractSessionMessageText(
        {
          choices: [{ message: { role: "assistant", content: "Final answer" } }],
          response: { role: "assistant", content: "Preferred final answer" },
        },
        "assistant",
      ),
    ).toBe("Preferred final answer");
  });

  it("uses the latest matching role in message arrays and preserves arbitrary JSON", () => {
    expect(
      extractSessionMessageText(
        [
          { role: "user", content: "First" },
          { role: "assistant", content: "Reply" },
          { role: "user", content: "Second" },
        ],
        "user",
      ),
    ).toBe("Second");
    expect(extractSessionMessageText({ custom: { nested: true } }, "assistant")).toContain(
      '"custom"',
    );
  });

  it("formats session metrics and identifiers across their display thresholds", () => {
    expect(formatNumber(12_345)).toBe("12,345");
    expect(formatNumber(123_456)).toBe("123K");
    expect(formatDuration(0.125)).toBe("125µs");
    expect(formatDuration(125)).toBe("125ms");
    expect(formatDuration(1_250)).toBe("1.25s");
    expect(formatCost(null)).toBe("—");
    expect(formatCost(0.00001)).toBe("<$0.0001");
    expect(formatCost(0.005)).toBe("$0.0050");
    expect(formatCost(1.25)).toBe("$1.25");
    expect(formatTimestamp("not-a-date")).toBe("not-a-date");
    expect(formatTimestamp("2026-08-05T00:00:00.000Z")).not.toBe("2026-08-05T00:00:00.000Z");
    expect(shortId("trace-1")).toBe("trace-1");
    expect(shortId("1234567890abcdef")).toBe("123456…cdef");
  });

  it("renders a clear empty trajectory state and thread details", () => {
    renderWithRouter(<SessionConversation detail={emptySession()} projectId="project-1" />);
    expect(screen.getByRole("heading", { name: "session-1" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Thread" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Overview" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Usage" })).toBeTruthy();
    expect(screen.getByText("No trajectory data captured")).toBeTruthy();
  });

  it("keeps successful session status outcome-only when child spans failed", () => {
    const detail = emptySession();
    detail.summary.spanErrorCount = 3;
    renderWithRouter(<SessionConversation detail={detail} projectId="project-1" />);
    expect(screen.getByText("Success")).toBeTruthy();
    expect(screen.queryByText(/recovered/i)).toBeNull();
  });

  it("renders inline tool steps in Trajectory mode and switches to Traces tree mode", () => {
    const detail = populatedSession();
    renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <SessionConversation detail={detail} projectId="project-1" />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Check ticket TICKET-1001")).toBeTruthy();
    expect(screen.getByText("get_ticket")).toBeTruthy();
    expect(screen.getByText("Checkout is blocked until reload.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Traces" }));
    expect(screen.getByRole("tree", { name: "Spans for ticket-triage" })).toBeTruthy();
    expect(screen.getByText("agent.run")).toBeTruthy();
    expect(screen.getByText("get_ticket")).toBeTruthy();
  });
});

function populatedSession(): SessionDetail {
  const base = emptySession();
  const trace = {
    projectId: "project-1",
    traceId: "a".repeat(32),
    name: "ticket-triage",
    serviceName: "support",
    status: "ok" as const,
    startedAt: "2026-08-05T00:00:00.000Z",
    endedAt: "2026-08-05T00:00:01.000Z",
    durationMs: 1_000,
    spanCount: 2,
    generationCount: 1,
    toolCount: 1,
    errorCount: 0,
    userId: "user-1",
    sessionId: "session-1",
    tags: [],
    model: "gpt-4.1",
    environment: "production",
    release: null,
    version: null,
    serviceVersion: null,
    inputTokens: 10,
    outputTokens: 5,
    totalTokens: 15,
    inputCost: 0.01,
    outputCost: 0.02,
    totalCost: 0.03,
    lastSeenAt: "2026-08-05T00:00:01.000Z",
  };
  return {
    ...base,
    traces: [trace],
    turns: [
      {
        trace,
        prompt: {
          spanId: "1".repeat(16),
          spanName: "agent.run",
          observationKind: "agent",
          value: { prompt: "Check ticket TICKET-1001" },
        },
        response: {
          spanId: "1".repeat(16),
          spanName: "agent.run",
          observationKind: "agent",
          value: { response: "Checkout is blocked until reload." },
        },
        spans: [
          {
            traceId: trace.traceId,
            spanId: "1".repeat(16),
            parentSpanId: null,
            name: "agent.run",
            observationKind: "agent",
            status: "ok",
            startTimeUnixNano: "1791890199000000000",
            endTimeUnixNano: "1791890200000000000",
            durationNano: "1000000000",
            serviceName: "support",
            model: null,
            totalTokens: 0,
            totalCost: null,
          },
          {
            traceId: trace.traceId,
            spanId: "2".repeat(16),
            parentSpanId: "1".repeat(16),
            name: "get_ticket",
            observationKind: "tool",
            status: "ok",
            startTimeUnixNano: "1791890199200000000",
            endTimeUnixNano: "1791890199500000000",
            durationNano: "300000000",
            serviceName: "support",
            model: null,
            totalTokens: 0,
            totalCost: null,
            inputPreview: '{"id":"TICKET-1001"}',
            outputPreview: '{"severity":"high"}',
          },
        ],
      },
    ],
  };
}

function emptySession(): SessionDetail {
  return {
    summary: {
      projectId: "project-1",
      sessionId: "session-1",
      userId: "user-1",
      startedAt: "2026-08-05T00:00:00.000Z",
      endedAt: "2026-08-05T00:00:01.000Z",
      durationMs: 1_000,
      traceCount: 1,
      errorCount: 0,
      spanErrorCount: 0,
      spanCount: 1,
      inputTokens: 10,
      outputTokens: 5,
      totalTokens: 15,
      inputCost: 0.01,
      outputCost: 0.02,
      totalCost: 0.03,
      status: "success",
      services: ["support"],
      environments: ["production"],
      models: ["gpt-4.1"],
      tags: [],
      lastSeenAt: "2026-08-05T00:00:01.000Z",
    },
    traces: [],
    turns: [],
    nextCursor: null,
  };
}
