import type { ClickHouseClient } from "@clickhouse/client";
import { describe, expect, it, vi } from "vitest";
import { getEvaluationDatasetDetail } from "../src/evaluation-dataset-store.js";
import { clickHouseClient } from "./clickhouse-client.js";

type QueryOptions = { query: string; query_params?: Record<string, unknown> };
const projectId = "11111111-1111-4111-8111-111111111111";

describe("evaluation dataset catalog", () => {
  it.each([
    { requestedVersion: undefined, selectedVersion: "v2" },
    { requestedVersion: "v1", selectedVersion: "v1" },
    { requestedVersion: null, selectedVersion: null },
    { requestedVersion: "", selectedVersion: "" },
  ])(
    "loads runs and payloads only for $selectedVersion",
    async ({ requestedVersion, selectedVersion }) => {
      const client = fakeClient({
        secondInput: "question",
        secondOutput: "different answer",
        versions: ["v2", "v1", null, ""],
      });
      const detail = await getEvaluationDatasetDetail(
        client,
        projectId,
        "support-cases",
        requestedVersion,
      );

      expect(detail?.selectedVersion).toMatchObject({
        version: selectedVersion,
        status: "complete",
        canonicalRunId: "run-1",
      });
      expect(detail?.cases[0]?.payload).toEqual({
        input: "question",
        expected: "answer",
        output: "first answer",
      });
      expect(detail?.runs.map((run) => run.id)).toEqual(["run-1", "run-2"]);
      expect(detail?.versions).toEqual(
        ["v2", "v1", null, ""].map((version) => ({
          version,
          caseCount: 1,
          runCount: 2,
          firstSeenAt: "2026-08-07T00:00:00.000Z",
          lastSeenAt: "2026-08-07T00:01:00.000Z",
        })),
      );
      const queries = vi
        .mocked(client.query)
        .mock.calls.map(([options]) => options as QueryOptions);
      const runQueries = queries.filter(({ query }) =>
        query.includes("SELECT * FROM evaluation_runs"),
      );
      expect(runQueries).toHaveLength(1);
      const expectedParams: Record<string, string> = {
        projectId,
        datasetName: "support-cases",
      };

      if (selectedVersion !== null) {
        expectedParams.datasetVersion = selectedVersion;
      }

      expect(runQueries[0]?.query_params).toEqual(expectedParams);

      if (selectedVersion === null)
        expect(runQueries[0]?.query).toContain("isNull(dataset_version)");

      expect(
        queries.filter(({ query }) => query.includes("SELECT project_id, id, run_id")),
      ).toHaveLength(2);
    },
  );

  it.each([
    { versions: ["v1"], requestedVersion: "missing" },
    { versions: [], requestedVersion: undefined },
  ])(
    "returns undefined without loading runs for an absent dataset or version",
    async ({ versions, requestedVersion }) => {
      const client = fakeClient({ secondInput: "question", secondOutput: "answer", versions });
      expect(
        await getEvaluationDatasetDetail(client, projectId, "support-cases", requestedVersion),
      ).toBeUndefined();
      expect(client.query).toHaveBeenCalledTimes(1);
    },
  );

  it("marks changed case definitions as conflicts while preserving the first snapshot", async () => {
    const detail = await getEvaluationDatasetDetail(
      fakeClient({ secondInput: "changed question", secondOutput: "different answer" }),
      projectId,
      "support-cases",
      "v1",
    );

    expect(detail?.selectedVersion).toMatchObject({
      version: "v1",
      status: "conflict",
      canonicalRunId: "run-1",
    });
    expect(detail?.cases[0]).toMatchObject({
      caseId: "case-1",
      payload: { input: "question", expected: "answer", output: "first answer" },
      conflict: true,
    });
  });

  it("does not treat changed target output as a dataset-version conflict", async () => {
    const detail = await getEvaluationDatasetDetail(
      fakeClient({ secondInput: "question", secondOutput: "different answer" }),
      projectId,
      "support-cases",
      "v1",
    );

    expect(detail?.selectedVersion.status).toBe("complete");
    expect(detail?.cases[0]?.conflict).toBe(false);
  });
});

function fakeClient(options: {
  secondInput: string;
  secondOutput: string;
  versions?: Array<string | null>;
}): ClickHouseClient {
  const query = vi.fn(async ({ query: sql, query_params: params }: QueryOptions) => ({
    json: async () => {
      if (sql.includes("SELECT dataset_version AS version")) {
        return (options.versions ?? ["v1"]).map((version) => ({
          version,
          run_count: "2",
          case_count: "1",
          first_seen_at: "2026-08-07 00:00:00.000",
          last_seen_at: "2026-08-07 00:01:00.000",
        }));
      }

      if (sql.includes("SELECT * FROM evaluation_runs")) return [runRow("run-1"), runRow("run-2")];

      if (sql.includes("SELECT run_id, count() AS results")) {
        return [aggregateRow("run-1"), aggregateRow("run-2")];
      }

      if (sql.includes("SELECT traces.run_id")) return [];

      if (sql.includes("SELECT count() AS total FROM evaluation_results")) return [{ total: "1" }];

      if (sql.includes("FROM evaluation_results FINAL")) {
        const runId = (params?.runIds as string[] | undefined)?.[0] ?? "run-1";
        return [
          evaluationRow(
            runId,
            runId === "run-1" ? "question" : options.secondInput,
            runId === "run-1" ? "first answer" : options.secondOutput,
          ),
        ];
      }

      return [];
    },
  }));
  return clickHouseClient({ query });
}

function runRow(id: string) {
  const offset = id === "run-1" ? "00:00" : "00:01";
  return {
    project_id: projectId,
    id,
    status: "completed",
    suite_name: "support",
    started_at: `2026-08-07 ${offset}:00.000`,
    completed_at: `2026-08-07 ${offset}:01.000`,
    duration_ms: "1000",
    case_count: "1",
    metric_names: ["quality"],
    passed: "1",
    failed: "0",
    invalid: "0",
    service_name: "test",
    environment: "test",
    release: null,
    dataset_name: "support-cases",
    dataset_version: "v1",
    metadata: "{}",
    expires_at: "2299-12-31 23:59:59.999",
    ingested_at: `2026-08-07 ${offset}:01.000`,
    ingest_version: "1",
    state_version: 2,
  };
}

function aggregateRow(runId: string) {
  return {
    run_id: runId,
    results: "1",
    passed: "1",
    failed: "0",
    invalid: "0",
    unknown: "0",
    evaluated_cases: "1",
    evaluated_traces: "1",
  };
}

function evaluationRow(runId: string, input: string, output: string) {
  return {
    project_id: projectId,
    id: `${runId}-result`,
    run_id: runId,
    timestamp: "2026-08-07 00:00:00.000",
    trace_id: "1234567890abcdef1234567890abcdef",
    observation_id: "1234567890abcdef",
    response_id: null,
    suite_name: "support",
    case_id: "case-1",
    metric_name: "quality",
    outcome: "pass",
    data_type: "BOOLEAN",
    numeric_value: "1",
    categorical_value: null,
    explanation: "Looks good",
    payload: JSON.stringify({ input, expected: "answer", output }),
    payload_status: "captured",
    config_id: null,
    service_name: "test",
    environment: "test",
    release: null,
    metadata: "{}",
    expires_at: "2299-12-31 23:59:59.999",
    ingested_at: "2026-08-07 00:00:00.000",
    ingest_version: "1",
  };
}
