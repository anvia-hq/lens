import { describe, expect, it, vi } from "vitest";
import { createLogsIngestionRouter } from "../src/modules/ingestion/logs-router.js";
import { createIngestionRouter } from "../src/modules/ingestion/router.js";
import { createApiMetrics } from "../src/utils/metrics.js";
import type { ApiDependencies } from "../src/utils/types.js";

const signals = [
  ["traces", createIngestionRouter, "lens_ingest_spans_rejected_total"],
  ["evaluation logs", createLogsIngestionRouter, "lens_ingest_evaluation_logs_rejected_total"],
] as const;

const authorization = `Basic ${Buffer.from("public:secret").toString("base64")}`;

describe.each(signals)("%s ingestion rejections", (_name, createRouter, metricName) => {
  function setup(waiting = 0) {
    const incrby = vi.fn().mockReturnThis();
    const redis = {
      multi: vi.fn().mockReturnThis(),
      incrby,
      expire: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([]),
    };
    const queue = { add: vi.fn(), getJob: vi.fn(), getWaitingCount: vi.fn(async () => waiting) };
    const metrics = createApiMetrics();
    const app = createRouter(
      {
        config: {
          INGESTION_KEY_PEPPER: "test-ingestion-pepper",
          INGESTION_QUEUE_MAX_WAITING: 5,
          OTLP_MAX_BODY_BYTES: 1_024,
          OTLP_RATE_LIMIT_PER_MINUTE: 600,
        },
        queues: { ingest: queue, evaluations: queue },
        postgres: { db: {} },
        redis,
        logger: { warn: vi.fn() },
      } as unknown as ApiDependencies,
      metrics,
      {
        authenticateIngestionKey: vi.fn(async () => ({
          apiKeyId: "key-1",
          project: { id: "project-1", state: "active", retentionDays: "30" },
        })) as never,
        recordProjectKeyUsage: vi.fn() as never,
        withinFixedWindowRateLimit: vi.fn(async () => true) as never,
      },
    );
    const post = (headers: Record<string, string>, body = "{}") =>
      app.request("/", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body,
      });
    const expectCounted = async (reason: string) => {
      expect(incrby).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(`:${reason}$`), 1);
      expect(await metrics.registry.getSingleMetricAsString(metricName)).toContain(
        `{reason="${reason}"} 1`,
      );
    };
    return { expectCounted, post };
  }

  it("counts requests without credentials and asks for Lens keys", async () => {
    const { expectCounted, post } = setup();
    const response = await post({});

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe('Basic realm="Lens ingestion"');
    expect(await response.json()).toMatchObject({
      error: { message: "Lens public and secret keys are required" },
    });
    await expectCounted("auth");
  });

  it("counts a full queue", async () => {
    const { expectCounted, post } = setup(5);
    const response = await post({ Authorization: authorization });

    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("5");
    await expectCounted("queue_capacity");
  });

  it("counts a body that cannot be decoded", async () => {
    const { expectCounted, post } = setup();
    const response = await post({ Authorization: authorization }, "not json");

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "invalid_otlp" } });
    await expectCounted("decode");
  });

  it("counts an unsupported content type", async () => {
    const { expectCounted, post } = setup();
    const response = await post({ "Content-Type": "text/plain", Authorization: authorization });

    expect(response.status).toBe(415);
    await expectCounted("content_type");
  });
});
