import { describe, expect, it, vi } from "vitest";
import { queryProjectInsights } from "../src/insights-store.js";
import { clickHouseClient } from "./clickhouse-client.js";

describe("queryProjectInsights", () => {
  const now = new Date("2026-12-11T12:00:00.000Z");

  it("ranks all six insight categories, hashes unique IDs for shared error prefixes, and forwards abort cancellation", async () => {
    const querySpy = vi.fn(async ({ query }: { query: string }) => ({
      json: async () => responseForQuery(query, true),
    }));
    const client = clickHouseClient({ query: querySpy });
    const controller = new AbortController();

    const result = await queryProjectInsights(
      client,
      "11111111-1111-4111-8111-111111111111",
      "24h",
      now,
      controller.signal,
    );

    expect(result.scannedTraces).toBe(64);
    expect(result.scannedSpans).toBe(448);
    expect(result.lastEventAt).toBe("2026-12-11T11:55:00.000Z");
    expect(new Set(result.items.map((item) => item.category))).toEqual(
      new Set([
        "tool_loop",
        "silent_tool_error",
        "error_cluster",
        "latency_regression",
        "token_spike",
        "eval_regression",
      ]),
    );

    const errorClusters = result.items.filter((item) => item.category === "error_cluster");
    expect(errorClusters).toHaveLength(2);
    expect(errorClusters[0]?.id).not.toBe(errorClusters[1]?.id);

    const evalItem = result.items.find((item) => item.category === "eval_regression");
    expect(evalItem?.affectedTraces).toBe(1);
    expect(evalItem?.totalOccurrences).toBe(3);

    const tokenItem = result.items.find((item) => item.category === "token_spike");
    expect(tokenItem?.summary).toContain("exceeded 2.5x the project median");
    expect(tokenItem?.model).toBe("gpt-4.1-mini");

    const latencyItem = result.items.find((item) => item.category === "latency_regression");
    expect(latencyItem?.metricLabel).toContain("+100% P95");

    expect(querySpy).toHaveBeenCalled();
    for (const [call] of querySpy.mock.calls) {
      expect(call).toEqual(
        expect.objectContaining({
          abort_signal: controller.signal,
          clickhouse_settings: { cancel_http_readonly_queries_on_client_close: 1 },
        }),
      );
    }
  });

  it("returns empty summary when project has no anomalies", async () => {
    const client = clickHouseClient({
      query: vi.fn(async ({ query }: { query: string }) => ({
        json: async () => responseForQuery(query, false),
      })),
    });
    const result = await queryProjectInsights(
      client,
      "11111111-1111-4111-8111-111111111111",
      "24h",
      now,
    );

    expect(result.scannedTraces).toBe(0);
    expect(result.items).toEqual([]);
    expect(result.summary).toEqual({
      total: 0,
      high: 0,
      medium: 0,
      low: 0,
      affectedTraces: 0,
    });
    expect(result.lastEventAt).toBeNull();
  });
});

function responseForQuery(query: string, populated: boolean): unknown[] {
  if (!populated) return [];

  if (query.includes("sum(span_count) AS spans")) {
    return [{ traces: 64, spans: 448 }];
  }

  if (query.includes("HAVING calls_in_trace >= 3")) {
    return [
      {
        service_name: "customer-support-agent",
        tool_name: "tool.search_knowledge_base",
        affected_traces: 4,
        total_calls: 19,
        max_calls: 6,
        first_seen: "2026-12-11 08:00:00.000",
        last_seen: "2026-12-11 11:30:00.000",
        sample_trace_ids: ["trace-loop-1"],
      },
    ];
  }

  if (query.includes("status = 'ok'") && query.includes("s.status = 'error'")) {
    return [
      {
        service_name: "customer-support-agent",
        tool_name: "tool.get_customer_context",
        affected_traces: 3,
        total_errors: 3,
        sample_message: "CRM profile cache miss",
        first_seen: "2026-12-11 09:00:00.000",
        last_seen: "2026-12-11 11:40:00.000",
        sample_trace_ids: ["trace-silent-1"],
      },
    ];
  }

  if (query.includes("Unhandled span error")) {
    const sharedPrefix = "Upstream gateway returned an unexpected error response while processing";
    return [
      {
        service_name: "billing-copilot",
        span_name: "tool.validate_policy",
        error_message: `${sharedPrefix} invoice A`,
        observation_kind: "tool",
        model: null,
        affected_traces: 2,
        total_errors: 2,
        first_seen: "2026-12-11 07:00:00.000",
        last_seen: "2026-12-11 10:00:00.000",
        sample_trace_ids: ["trace-err-1"],
      },
      {
        service_name: "billing-copilot",
        span_name: "tool.validate_policy",
        error_message: `${sharedPrefix} invoice B`,
        observation_kind: "tool",
        model: null,
        affected_traces: 2,
        total_errors: 2,
        first_seen: "2026-12-11 07:30:00.000",
        last_seen: "2026-12-11 10:15:00.000",
        sample_trace_ids: ["trace-err-1"],
      },
    ];
  }

  if (query.includes("quantileTDigestIf(0.95)")) {
    return [
      {
        service_name: "customer-support-agent",
        current_traces: 12,
        previous_traces: 10,
        current_p95: 4_000,
        previous_p95: 2_000,
        first_seen: "2026-12-11 08:00:00.000",
        last_seen: "2026-12-11 11:50:00.000",
        sample_trace_ids: ["trace-loop-1"],
      },
    ];
  }

  if (query.includes("CROSS JOIN stats")) {
    return [
      {
        service_name: "customer-support-agent",
        model_name: "gpt-4.1-mini",
        affected_traces: 3,
        avg_tokens: 12_500,
        max_tokens: 16_000,
        median_tokens: 2_000,
        first_seen: "2026-12-11 08:00:00.000",
        last_seen: "2026-12-11 11:45:00.000",
        sample_trace_ids: ["trace-loop-1"],
      },
    ];
  }

  if (query.includes("FROM evaluation_results FINAL")) {
    return [
      {
        suite_name: "support-policy-v2",
        metric_name: "task_accuracy",
        total_count: 10,
        failed_count: 3,
        affected_traces: 1,
        service_name: "customer-support-agent",
        sample_explanation: "Missed refund cap check",
        first_seen: "2026-12-11 06:00:00.000",
        last_seen: "2026-12-11 11:00:00.000",
        sample_trace_ids: ["trace-err-1"],
      },
    ];
  }

  if (query.includes("AND trace_id IN {traceIds:Array(String)}")) {
    return [
      {
        trace_id: "trace-loop-1",
        name: "Resolve delayed shipment",
        service_name: "customer-support-agent",
        started_at: "2026-12-11 11:30:00.000",
        duration_ms: 6420,
        status: "ok",
      },
      {
        trace_id: "trace-silent-1",
        name: "Check return eligibility",
        service_name: "customer-support-agent",
        started_at: "2026-12-11 11:40:00.000",
        duration_ms: 3180,
        status: "ok",
      },
      {
        trace_id: "trace-err-1",
        name: "Explain invoice variance",
        service_name: "billing-copilot",
        started_at: "2026-12-11 10:00:00.000",
        duration_ms: 2100,
        status: "error",
      },
    ];
  }

  if (query.includes("maxOrNull(ingested_at)")) {
    return [{ last_event_at: "2026-12-11 11:55:00.000" }];
  }

  return [];
}
