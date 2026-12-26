import type { EvaluationResult, SpanDetail, TraceDetail } from "@lens/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TraceSpanView } from "../types";
import { analyzeSpanPayload, flattenStructuredEntries } from "../utils/span-payload";
import {
  buildSpanForest,
  buildTraceSpanForest,
  flattenSpanForest,
  jsonSyntaxTokens,
  rawTraceJson,
  searchTraceSpans,
  spanTimelinePosition,
  traceReviewDatasetCase,
  traceTimelineBounds,
} from "../utils/trace-detail";
import { MobileTraceLayout } from "./mobile-trace-layout";
import { SpanInspector } from "./span-inspector";
import { TraceDetailExplorer } from "./trace-detail-explorer";
import { TraceHeader } from "./trace-header";
import { TraceNavigator } from "./trace-navigator";

afterEach(cleanup);

describe("trace detail model", () => {
  it("builds chronological span trees and recovers orphans and cycles", () => {
    const parent = span({ spanId: "parent", name: "parent", startTimeUnixNano: nano(0) });
    const child = span({
      spanId: "child",
      parentSpanId: "parent",
      name: "child",
      startTimeUnixNano: nano(10),
    });
    const orphan = span({
      spanId: "orphan",
      parentSpanId: "missing",
      name: "orphan",
      startTimeUnixNano: nano(20),
    });

    const forest = buildSpanForest([child, orphan, parent]);
    expect(forest.map((node) => node.span.spanId)).toEqual(["parent", "orphan"]);
    expect(forest[0]?.children.map((node) => node.span.spanId)).toEqual(["child"]);
    expect(flattenSpanForest(forest).map((row) => [row.span.spanId, row.depth])).toEqual([
      ["parent", 0],
      ["child", 1],
      ["orphan", 0],
    ]);
    expect(flattenSpanForest(forest, new Set(["parent"])).map((row) => row.span.spanId)).toEqual([
      "parent",
      "orphan",
    ]);

    const cycle = buildSpanForest([
      span({ spanId: "a", parentSpanId: "b" }),
      span({ spanId: "b", parentSpanId: "a", startTimeUnixNano: nano(1) }),
    ]);
    expect(flattenSpanForest(cycle).map((row) => row.span.spanId)).toEqual(["a", "b"]);
  });

  it("searches useful span fields and calculates safe timeline geometry", () => {
    const subject = detail([
      span({ spanId: "root", name: "agent.run", serviceName: "support", model: null }),
      span({
        spanId: "generation",
        parentSpanId: "root",
        name: "model.generate",
        observationKind: "generation",
        model: "gpt-4.1",
        startTimeUnixNano: nano(25),
        endTimeUnixNano: nano(75),
        durationNano: durationNano(50),
      }),
    ]);

    expect(searchTraceSpans(subject.spans, "GPT-4.1").map((item) => item.spanId)).toEqual([
      "generation",
    ]);
    expect(searchTraceSpans(subject.spans, "support")).toHaveLength(2);
    const bounds = traceTimelineBounds(subject);
    const generation = subject.spans[1];
    expect(generation).toBeDefined();
    expect(bounds.durationMs).toBe(100);

    if (generation === undefined) throw new Error("Generation fixture was not created");

    expect(spanTimelinePosition(generation, bounds)).toEqual({ left: 180, width: 360 });
    expect(
      spanTimelinePosition(
        span({ durationNano: "0", startTimeUnixNano: nano(100), endTimeUnixNano: nano(100) }),
        bounds,
      ).width,
    ).toBe(2);
  });

  it("shows a provisional root while a running trace is waiting for its root span", () => {
    const subject = detail([
      span({
        spanId: "child",
        parentSpanId: "pending-root",
        name: "tool.read_file",
        observationKind: "tool",
      }),
    ]);
    subject.summary.status = "running";

    const forest = buildTraceSpanForest(subject);
    expect(forest).toHaveLength(1);
    expect(forest[0]?.span.name).toBe("support-agent");
    expect(forest[0]?.provisional).toBe(true);
    expect(forest[0]?.children.map((node) => node.span.spanId)).toEqual(["child"]);
    expect(flattenSpanForest(forest).map((row) => [row.span.name, row.depth])).toEqual([
      ["support-agent", 0],
      ["tool.read_file", 1],
    ]);

    const onSelectSpan = vi.fn();
    const { container } = render(
      <TraceNavigator
        collapsed={new Set()}
        detail={subject}
        forest={forest}
        search=""
        view="tree"
        onCollapsedChange={() => undefined}
        onSearchChange={() => undefined}
        onSelectSpan={onSelectSpan}
        onViewChange={() => undefined}
      />,
    );
    const provisionalRoot = screen.getByText("support-agent").closest("button");
    expect(provisionalRoot?.hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("RUNNING")).toBeTruthy();
    expect(container.querySelector('[data-tree-line="children"]')).toBeTruthy();
    expect(container.querySelector('[data-tree-depth="1"] [data-tree-line="elbow"]')).toBeTruthy();

    const finished = detail([
      span({ spanId: "pending-root", name: "agent.run" }),
      subject.spans[0] as SpanDetail,
    ]);
    const finishedForest = buildTraceSpanForest(finished);
    expect(finishedForest[0]?.span.spanId).toBe("pending-root");
    expect(finishedForest[0]?.provisional).not.toBe(true);
  });

  it("formats message payloads and tokenizes raw JSON", () => {
    const value = {
      instructions: "Answer clearly.",
      messages: [
        { role: "user", content: "Hello" },
        { role: "assistant", content: [{ type: "text", text: "Hi" }] },
      ],
    };
    expect(rawTraceJson(value)).toContain('"messages"');
    expect(jsonSyntaxTokens('{"ok":true,"count":2}').map((token) => token.type)).toContain("key");
    expect(jsonSyntaxTokens('{"ok":true,"count":2}').map((token) => token.type)).toContain(
      "boolean",
    );

    const analyzed = analyzeSpanPayload({
      messages: [{ role: "user", content: "Hello" }],
      model: "gpt-5",
      temperature: 0.2,
    });
    expect(analyzed.messages).toHaveLength(1);
    expect(analyzed.additional).toEqual({ model: "gpt-5", temperature: 0.2 });

    const completion = analyzeSpanPayload({
      choices: [
        {
          message: {
            role: "assistant",
            content: null,
            tool_calls: [{ function: { name: "lookup_order", arguments: '{"orderId":"A-1"}' } }],
          },
        },
      ],
      usage: { total_tokens: 42 },
    });
    expect(completion.messages[0]?.toolCalls[0]).toMatchObject({
      name: "lookup_order",
      value: { orderId: "A-1" },
    });
    expect(completion.additional).toEqual({ usage: { total_tokens: 42 } });
    const response = analyzeSpanPayload({
      output: [
        { type: "reasoning", summary: [{ type: "summary_text", text: "Check the evidence." }] },
        { type: "message", role: "assistant", content: [{ type: "output_text", text: "42" }] },
      ],
    });
    expect(response.messages.map(({ role, content }) => ({ role, content }))).toEqual([
      { role: "reasoning", content: "Check the evidence." },
      { role: "assistant", content: "42" },
    ]);
    expect(flattenStructuredEntries({ trace: { id: "trace-1" }, sampled: true })).toEqual([
      { path: "trace.id", label: "Id", value: "trace-1" },
      { path: "sampled", label: "Sampled", value: true },
    ]);
  });

  it("turns a reviewed trace into a managed dataset case", () => {
    const subject = detail([
      span({ spanId: "root", input: { prompt: "Hello" }, output: { answer: "Hi" } }),
    ]);
    const review = {
      outcome: "fail",
      explanation: "Wrong tone",
      reviewer: { id: "user-1", name: "Ada" },
      ingestedAt: "2026-08-05T01:00:00.000Z",
    } as EvaluationResult;
    expect(traceReviewDatasetCase(subject, review, subject.spans[0] as SpanDetail)).toEqual({
      id: "trace-1",
      input: { prompt: "Hello" },
      expected: { answer: "Hi" },
      metadata: {
        sourceTraceId: "trace-1",
        reviewOutcome: "fail",
        reviewExplanation: "Wrong tone",
        reviewerId: "user-1",
        reviewerName: "Ada",
        reviewedAt: "2026-08-05T01:00:00.000Z",
      },
    });
  });
});

describe("trace detail controls", () => {
  it("renders connector lines, collapses branches, searches, and switches timeline mode", () => {
    const subject = detail([
      span({ spanId: "root", name: "agent.run" }),
      span({
        spanId: "turn-1",
        parentSpanId: "root",
        name: "turn.1",
        status: "error",
        startTimeUnixNano: nano(10),
      }),
      span({
        spanId: "generation",
        parentSpanId: "turn-1",
        name: "model.generate",
        observationKind: "generation",
        startTimeUnixNano: nano(20),
      }),
      span({
        spanId: "turn-2",
        parentSpanId: "root",
        name: "turn.2",
        startTimeUnixNano: nano(30),
      }),
      span({
        spanId: "failed-tool",
        parentSpanId: "turn-2",
        name: "tool.read_file",
        observationKind: "tool",
        status: "error",
        startTimeUnixNano: nano(40),
      }),
    ]);
    const forest = buildSpanForest(subject.spans);

    function Harness() {
      const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
      const [search, setSearch] = useState("");
      const [view, setView] = useState<TraceSpanView>("tree");
      return (
        <div className="h-[600px]">
          <TraceNavigator
            collapsed={collapsed}
            detail={subject}
            forest={forest}
            search={search}
            selectedSpanId="root"
            view={view}
            onCollapsedChange={setCollapsed}
            onSearchChange={setSearch}
            onSelectSpan={() => undefined}
            onViewChange={setView}
          />
        </div>
      );
    }

    const { container } = render(<Harness />);
    expect(screen.getByText("model.generate")).toBeTruthy();
    expect(container.querySelector('[data-tree-line="elbow"]')).toBeTruthy();
    expect(
      container.querySelector('[data-tree-depth="2"] [data-tree-line="ancestor"]'),
    ).toBeTruthy();
    const failedTurnTreeRow = screen.getByText("turn.1").closest("button");
    const failedToolTreeRow = screen.getByText("tool.read_file").closest("button");
    expect(failedTurnTreeRow?.textContent).toContain("ERROR");
    expect(failedToolTreeRow?.textContent).toContain("ERROR");
    fireEvent.click(screen.getByRole("button", { name: "Collapse agent.run" }));
    expect(screen.queryByText("model.generate")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Expand agent.run" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Search spans" }), {
      target: { value: "generate" },
    });
    expect(screen.getByLabelText("Span search results")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Search spans" }), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Timeline view" }));
    expect(screen.getByRole("region", { name: "Span timeline" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Graph view" })).toBeTruthy();
    const failedToolRow = screen.getByText("tool.read_file").closest("button");
    expect(failedToolRow?.querySelector(".bg-observation-tool")).toBeTruthy();
    expect(screen.getAllByText("ERROR")).toHaveLength(2);
  });

  it("offers graph as a responsive navigation tab", () => {
    const subject = detail([span({ spanId: "root" })]);
    const onTabChange = vi.fn();
    render(
      <MobileTraceLayout
        activeTab="tree"
        collapsed={new Set()}
        detail={subject}
        forest={buildSpanForest(subject.spans)}
        search=""
        onCollapsedChange={() => undefined}
        onSearchChange={() => undefined}
        onSelectSpan={() => undefined}
        onTabChange={onTabChange}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "graph" }));
    expect(onTabChange).toHaveBeenCalledWith("graph");
  });

  it("switches span fields independently without hiding additional input", () => {
    const subject = span({
      input: { messages: [{ role: "user", content: "Hello" }], model: "gpt-5" },
      output: { role: "assistant", content: "Hi" },
    });
    render(<SpanInspector span={subject} />);
    expect(screen.getByText("Hello")).toBeTruthy();
    expect(screen.getByText("Hi")).toBeTruthy();
    expect(screen.getByText("Additional fields")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Raw" })[0] as HTMLElement);
    expect(screen.getByRole("button", { name: "Copy Input JSON" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copy Output JSON" })).toBeNull();

    fireEvent.click(screen.getByText("Metadata"));
    fireEvent.click(screen.getByRole("button", { name: "JSON" }));
    expect(screen.getByRole("button", { name: "Copy Metadata JSON" })).toBeTruthy();
  });

  it.each([
    ["Anvia", { "anvia.generation.first_delta_ms": 420 }, "420ms"],
    ["OpenTelemetry", { "gen_ai.response.time_to_first_chunk": 1.25 }, "1.25s"],
    [
      "Langfuse",
      { "langfuse.observation.completion_start_time": '"2026-01-01T00:00:00.300Z"' },
      "300ms",
    ],
  ])("shows the time to first token reported by %s", (_source, spanAttributes, expected) => {
    render(
      <SpanInspector
        span={span({
          startTimeUnixNano: String(BigInt(Date.parse("2026-01-01T00:00:00Z")) * 1_000_000n),
          spanAttributes,
        })}
      />,
    );
    expect(screen.getByText("First token").nextElementSibling?.textContent).toBe(expected);
  });

  it.each<SpanDetail["spanAttributes"]>([
    {},
    { "anvia.generation.first_delta_ms": -1 },
    { "anvia.generation.first_delta_ms": "" },
  ])("hides the time to first token when it was not reported (%o)", (spanAttributes) => {
    render(<SpanInspector span={span({ spanAttributes })} />);
    expect(screen.queryByText("First token")).toBeNull();
  });

  it.each([0, 1, 100, 101, 250])(
    "shows a truncation notice only for partial evaluation results (%i)",
    (total) => {
      const subject = detail([]);
      subject.summary.sessionId = null;
      subject.evaluations = Array.from(
        { length: Math.min(total, 100) },
        (_, index) =>
          ({
            id: `evaluation-${index}`,
            metricName: "accuracy",
            numericValue: 1,
            outcome: "pass",
          }) as EvaluationResult,
      );
      subject.evaluationsTotal = total;
      subject.evaluationsTruncated = total > 100;
      render(<TraceHeader detail={subject} projectId={subject.summary.projectId} />);

      if (total > 100) {
        expect(screen.getByRole("status").textContent).toBe(
          `Showing the newest 100 of ${total} evaluations. Older results are not shown.`,
        );
      } else {
        expect(screen.queryByRole("status")).toBeNull();
      }
    },
  );

  it("renders the complete desktop explorer without a card wrapper", () => {
    const subject = detail([span({ spanId: "root", input: { prompt: "Hello" } })]);
    subject.summary.sessionId = null;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TraceDetailExplorer
          detail={subject}
          projectId={subject.summary.projectId}
          selectedSpan={subject.spans[0] as SpanDetail}
          selectedSpanId="root"
          view="tree"
          onSelectSpan={() => undefined}
          onViewChange={() => undefined}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByRole("heading", { name: "support-agent" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Trace spans" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Selected span data" })).toBeTruthy();
  });

  it("renders single-trace trajectory steps and switches to tree view", () => {
    const onSelectSpan = vi.fn();
    const onViewChange = vi.fn();
    const root = {
      ...span({ spanId: "root", name: "agent.run", observationKind: "agent" }),
      inputPreview: "Find ticket TICKET-1001",
      outputPreview: "Checkout regression confirmed.",
    };
    const tool = {
      ...span({
        spanId: "tool-1",
        parentSpanId: "root",
        name: "get_ticket",
        observationKind: "tool",
        startTimeUnixNano: nano(20),
        endTimeUnixNano: nano(60),
        durationNano: durationNano(40),
      }),
      inputPreview: '{"id":"TICKET-1001"}',
      outputPreview: '{"severity":"high"}',
    };
    const subject = detail([root, tool]);
    subject.summary.sessionId = null;

    render(
      <QueryClientProvider client={new QueryClient()}>
        <TraceDetailExplorer
          detail={subject}
          projectId={subject.summary.projectId}
          selectedSpan={root}
          selectedSpanId="root"
          view="trajectory"
          onSelectSpan={onSelectSpan}
          onViewChange={onViewChange}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Find ticket TICKET-1001")).toBeTruthy();
    expect(screen.getByText("get_ticket")).toBeTruthy();
    expect(screen.getByText("Checkout regression confirmed.")).toBeTruthy();

    fireEvent.click(screen.getByText("get_ticket"));
    expect(onSelectSpan).toHaveBeenCalledWith("tool-1");

    fireEvent.click(screen.getByRole("button", { name: "Tree view" }));
    expect(onViewChange).toHaveBeenCalledWith("tree");
  });
});

function detail(spans: SpanDetail[]): TraceDetail {
  return {
    evaluations: [],
    evaluationsTotal: 0,
    evaluationsTruncated: false,
    summary: {
      projectId: "00000000-0000-0000-0000-000000000001",
      traceId: "trace-1",
      name: "support-agent",
      serviceName: "support",
      status: "ok",
      startedAt: new Date(baseMs).toISOString(),
      endedAt: new Date(baseMs + 100).toISOString(),
      durationMs: 100,
      spanCount: spans.length,
      generationCount: spans.filter((item) => item.observationKind === "generation").length,
      toolCount: spans.filter((item) => item.observationKind === "tool").length,
      errorCount: spans.filter((item) => item.status === "error").length,
      userId: null,
      sessionId: "session-1",
      tags: [],
      model: null,
      environment: "production",
      release: null,
      version: null,
      serviceVersion: null,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      inputCost: null,
      outputCost: null,
      totalCost: null,
      lastSeenAt: new Date(baseMs + 100).toISOString(),
    },
    spans,
  };
}

const baseMs = Date.parse("2026-08-05T00:00:00.000Z");

function nano(offsetMs: number): string {
  return String(BigInt(baseMs + offsetMs) * 1_000_000n);
}

function durationNano(ms: number): string {
  return String(BigInt(ms) * 1_000_000n);
}

function span(overrides: Partial<SpanDetail> = {}): SpanDetail {
  return {
    traceId: "trace-1",
    spanId: "span-1",
    parentSpanId: null,
    traceState: "",
    name: "agent.run",
    kind: 1,
    observationKind: "agent",
    status: "ok",
    statusMessage: "",
    startTimeUnixNano: nano(0),
    endTimeUnixNano: nano(100),
    durationNano: durationNano(100),
    serviceName: "support",
    scopeName: "test",
    scopeVersion: "1.0.0",
    resourceAttributes: {},
    spanAttributes: {},
    events: [],
    links: [],
    traceName: "support-agent",
    userId: null,
    sessionId: "session-1",
    tags: [],
    version: null,
    environment: "production",
    release: null,
    serviceVersion: null,
    model: null,
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    inputCost: null,
    outputCost: null,
    totalCost: null,
    input: null,
    output: null,
    ingestedAt: new Date(baseMs + 100).toISOString(),
    ...overrides,
  };
}
