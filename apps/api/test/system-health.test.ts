import type { SystemMonitorSnapshot } from "@lens/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  collectSystemHealth,
  cpuStatus,
  fetchMonitorSnapshot,
  memoryStatus,
  type SystemHealthOverrides,
} from "../src/modules/system/health.js";
import type { ApiDependencies } from "../src/utils/types.js";

const queryClickHouseCapacity = vi.fn();
const queryPostgresDatabaseBytes = vi.fn();
const queryIngestionThroughput = vi.fn();
const listWorkerHeartbeats = vi.fn();
const queryQueueHealth = vi.fn();
const readIngestionRejections = vi.fn();

const overrides: SystemHealthOverrides = {
  queryClickHouseCapacity: queryClickHouseCapacity as never,
  queryPostgresDatabaseBytes: queryPostgresDatabaseBytes as never,
  queryIngestionThroughput: queryIngestionThroughput as never,
  listWorkerHeartbeats: listWorkerHeartbeats as never,
  queryQueueHealth: queryQueueHealth as never,
  readIngestionRejections: readIngestionRejections as never,
};

const monitorSnapshot: SystemMonitorSnapshot = {
  version: 1,
  sampledAt: "2026-08-17T00:00:00.000Z",
  uptimeSeconds: 3600,
  cpu: { usagePercent: 20, logicalCores: 4, load1: 0.5 },
  memory: { totalBytes: 1000, usedBytes: 500, availableBytes: 500, usagePercent: 50 },
  swap: { totalBytes: 0, usedBytes: 0, availableBytes: 0, usagePercent: 0 },
  disk: { path: "/", totalBytes: 1000, usedBytes: 600, availableBytes: 400, usagePercent: 60 },
};

beforeEach(() => {
  vi.restoreAllMocks();
  queryPostgresDatabaseBytes.mockReset().mockResolvedValue(100);
  queryClickHouseCapacity.mockReset().mockResolvedValue({
    databaseBytes: 200,
    disks: [{ name: "default", path: "/clickhouse", totalBytes: 1000, availableBytes: 400 }],
  });
  queryIngestionThroughput.mockReset().mockResolvedValue({
    lastEventAt: new Date().toISOString(),
    spansLastHour: 120,
    spansLast24h: 4_800,
    activeProjects24h: 2,
  });
  readIngestionRejections.mockReset().mockResolvedValue([]);
  listWorkerHeartbeats.mockReset().mockResolvedValue(["2026-08-17T00:00:00.000Z"]);
  queryQueueHealth.mockReset().mockResolvedValue([
    {
      name: "Trace ingestion",
      waiting: 1,
      active: 1,
      delayed: 0,
      failed: 0,
      oldestWaitingSeconds: 2,
    },
  ]);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(monitorSnapshot) }),
  );
});

afterEach(() => {
  vi.useRealTimers();
});

describe("system health aggregation", () => {
  it("returns a complete healthy snapshot", async () => {
    await expect(fetchMonitorSnapshot("http://monitor:3100")).resolves.toEqual(monitorSnapshot);
    const health = await collectSystemHealth(dependencies(), overrides);

    expect(health.machine.status).toBe("healthy");
    expect(health.services.postgres.status).toBe("healthy");
    expect(health.services.clickhouse.status).toBe("healthy");
    expect(health.services.redis.status).toBe("healthy");
    expect(health.services.worker.status).toBe("healthy");
    expect(health.queueStatus.status).toBe("healthy");
    expect(health.overall).toBe("healthy");
    expect(health.machine.snapshot).toEqual(monitorSnapshot);
    expect(health.services.postgres.databaseBytes).toBe(100);
    expect(health.services.clickhouse.disks[0]?.usagePercent).toBe(60);
    expect(health.services.redis.usedMemoryBytes).toBe(500);
    expect(health.services.worker.activeInstances).toBe(1);
    expect(health.queues[0]?.waiting).toBe(1);
    expect(health.ingestion).toMatchObject({
      status: "healthy",
      spansLastHour: 120,
      spansLast24h: 4800,
      activeProjects24h: 2,
    });
  });

  it("warns when telemetry ingestion goes stale", async () => {
    queryIngestionThroughput.mockResolvedValueOnce({
      lastEventAt: new Date(Date.now() - 4 * 3_600_000).toISOString(),
      spansLastHour: 0,
      spansLast24h: 50,
      activeProjects24h: 1,
    });
    const health = await collectSystemHealth(dependencies(), overrides);
    expect(health.ingestion.status).toBe("warning");
    expect(health.ingestion.message).toContain("No telemetry received");
    expect(health.overall).toBe("warning");
  });

  it("goes critical when the ingest queue is backing up", async () => {
    queryQueueHealth.mockResolvedValueOnce([
      {
        name: "Trace ingestion",
        waiting: 500,
        active: 2,
        delayed: 0,
        failed: 0,
        oldestWaitingSeconds: 600,
      },
    ]);
    const health = await collectSystemHealth(dependencies(), overrides);
    expect(health.ingestion.status).toBe("critical");
    expect(health.ingestion.queue?.oldestWaitingSeconds).toBe(600);
    expect(health.overall).toBe("critical");
  });

  it("keeps partial results and marks required failures critical", async () => {
    queryPostgresDatabaseBytes.mockRejectedValueOnce(new Error("down"));
    listWorkerHeartbeats.mockResolvedValueOnce([]);
    const health = await collectSystemHealth(dependencies({ monitorUrl: undefined }), overrides);

    expect(health.overall).toBe("critical");
    expect(health.machine.status).toBe("not_configured");
    expect(health.services.postgres).toMatchObject({
      status: "critical",
      message: "PostgreSQL is unavailable",
      databaseBytes: null,
    });
    expect(health.services.worker).toMatchObject({
      status: "critical",
      activeInstances: 0,
      message: "No active worker heartbeat",
    });
    expect(health.services.clickhouse.status).toBe("healthy");
  });

  it("applies resource warning and critical thresholds", () => {
    expect(cpuStatus(84.9)).toBe("healthy");
    expect(cpuStatus(85)).toBe("warning");
    expect(cpuStatus(95)).toBe("critical");
    expect(memoryStatus(80)).toBe("warning");
    expect(memoryStatus(90)).toBe("critical");
  });

  it("uses every configured host disk when calculating machine health", async () => {
    const dockerDisk = {
      path: "/mnt/docker",
      name: "Docker data",
      totalBytes: 10_000,
      usedBytes: 9_500,
      availableBytes: 500,
      usagePercent: 95,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            ...monitorSnapshot,
            disks: [monitorSnapshot.disk, dockerDisk],
          }),
      }),
    );

    const health = await collectSystemHealth(dependencies(), overrides);

    expect(health.machine.status).toBe("critical");
    expect(health.machine.snapshot?.disks).toEqual([monitorSnapshot.disk, dockerDisk]);
  });

  it("aborts a database probe when its deadline expires", async () => {
    vi.useFakeTimers();
    let probeSignal: AbortSignal | undefined;
    queryPostgresDatabaseBytes.mockImplementationOnce((_sql: unknown, signal?: AbortSignal) => {
      probeSignal = signal;
      return new Promise((_, reject) => {
        signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      });
    });

    const collecting = collectSystemHealth(dependencies(), overrides);
    await vi.advanceTimersByTimeAsync(2_000);
    const health = await collecting;

    expect(probeSignal?.aborted).toBe(true);
    expect(health.services.postgres.status).toBe("critical");
  });

  it("forwards the probe abort signal to ClickHouse ingestion throughput queries", async () => {
    vi.useFakeTimers();
    let throughputSignal: AbortSignal | undefined;
    queryIngestionThroughput.mockImplementationOnce(
      (_client: unknown, _now: unknown, signal?: AbortSignal) => {
        throughputSignal = signal;
        return new Promise((_, reject) => {
          signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
        });
      },
    );

    const collecting = collectSystemHealth(dependencies(), overrides);
    await vi.advanceTimersByTimeAsync(2_000);
    const health = await collecting;

    expect(throughputSignal?.aborted).toBe(true);
    expect(health.ingestion.status).toBe("unavailable");
  });
});

function dependencies(options: { monitorUrl?: string } = { monitorUrl: "http://monitor:3100" }) {
  return {
    config: {
      SYSTEM_MONITOR_URL: options.monitorUrl,
      CLICKHOUSE_DATABASE: "lens",
      INGESTION_QUEUE_MAX_WAITING: 500,
    },
    postgres: { sql: vi.fn() },
    clickhouse: {},
    systemHealthRedis: {
      ping: vi.fn().mockResolvedValue("PONG"),
      info: vi.fn().mockResolvedValue("used_memory:500\nmaxmemory:1000\n"),
    },
    systemHealthQueues: {},
  } as unknown as ApiDependencies;
}
