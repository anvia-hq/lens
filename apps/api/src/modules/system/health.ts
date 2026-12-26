import type {
  SystemCapacity,
  SystemHealth,
  SystemHealthOverallStatus,
  SystemHealthStatus,
  SystemMonitorSnapshot,
  SystemQueueHealth,
} from "@lens/contracts";
import { systemMonitorSnapshotSchema } from "@lens/contracts";
import {
  queryClickHouseCapacity,
  queryIngestionThroughput,
  queryPostgresDatabaseBytes,
} from "@lens/db";
import { listWorkerHeartbeats, queryQueueHealth, queueDefinitions } from "@lens/queue";
import type { ApiDependencies } from "../../utils/types.js";
import { readIngestionRejections } from "../ingestion/counters.js";

const PROBE_TIMEOUT_MS = 2_000;

export type SystemHealthOverrides = {
  queryClickHouseCapacity?: typeof queryClickHouseCapacity;
  queryPostgresDatabaseBytes?: typeof queryPostgresDatabaseBytes;
  queryIngestionThroughput?: typeof queryIngestionThroughput;
  listWorkerHeartbeats?: typeof listWorkerHeartbeats;
  queryQueueHealth?: typeof queryQueueHealth;
  readIngestionRejections?: typeof readIngestionRejections;
};

export async function collectSystemHealth(
  deps: ApiDependencies,
  overrides?: SystemHealthOverrides,
): Promise<SystemHealth> {
  const readPostgresBytes = overrides?.queryPostgresDatabaseBytes ?? queryPostgresDatabaseBytes;
  const readClickHouseCapacity = overrides?.queryClickHouseCapacity ?? queryClickHouseCapacity;
  const readWorkerHeartbeats = overrides?.listWorkerHeartbeats ?? listWorkerHeartbeats;
  const readQueueHealth = overrides?.queryQueueHealth ?? queryQueueHealth;
  const readThroughput = overrides?.queryIngestionThroughput ?? queryIngestionThroughput;
  const readRejections = overrides?.readIngestionRejections ?? readIngestionRejections;
  const [monitor, postgres, clickhouse, redis, workers, queues, ingestMetrics] = await Promise.all([
    probeMonitor(deps.config.SYSTEM_MONITOR_URL),
    probe("PostgreSQL is unavailable", (signal) => readPostgresBytes(deps.postgres.sql, signal)),
    probe("ClickHouse is unavailable", (signal) =>
      readClickHouseCapacity(deps.clickhouse, deps.config.CLICKHOUSE_DATABASE, signal),
    ),
    probe("Redis is unavailable", async () => {
      const [pong, info] = await Promise.all([
        deps.systemHealthRedis.ping(),
        deps.systemHealthRedis.info("memory"),
      ]);

      if (pong !== "PONG") throw new Error("Unexpected Redis response");

      const memory = parseRedisMemory(info);
      return memory;
    }),
    probe("Worker heartbeat is unavailable", () => readWorkerHeartbeats(deps.systemHealthRedis)),
    probe("Queue metrics are unavailable", () => readQueueHealth(deps.systemHealthQueues)),
    probe("Ingestion metrics are unavailable", (signal) =>
      Promise.all([
        readThroughput(deps.clickhouse, new Date(), signal),
        readRejections(deps.systemHealthRedis),
      ]),
    ),
  ]);

  const machine = machineHealth(monitor, deps.config.SYSTEM_MONITOR_URL !== undefined);
  const postgresStatus = postgres.ok ? "healthy" : "critical";
  const clickhouseDisks = clickhouse.ok
    ? clickhouse.value.disks.map((disk) => ({
        name: disk.name,
        path: disk.path,
        ...capacity(disk.totalBytes, disk.availableBytes),
      }))
    : [];
  const clickhouseStatus = clickhouse.ok
    ? highestStatus(clickhouseDisks.map((disk) => capacityStatus(disk.usagePercent)))
    : "critical";
  const redisCapacity =
    redis.ok && redis.value.maxMemoryBytes > 0
      ? capacity(
          redis.value.maxMemoryBytes,
          redis.value.maxMemoryBytes - redis.value.usedMemoryBytes,
        )
      : null;
  let redisStatus: SystemHealthOverallStatus = "critical";

  if (redis.ok) {
    redisStatus = redisCapacity === null ? "healthy" : capacityStatus(redisCapacity.usagePercent);
  }

  const workerStatus = workers.ok && workers.value.length > 0 ? "healthy" : "critical";
  const queueStatus = queues.ok ? "healthy" : "unavailable";
  const ingestionQueue = queues.ok
    ? (queues.value.find((queue) => queue.name === queueDefinitions.ingest.displayName) ?? null)
    : null;
  const ingestion = ingestionHealth(
    ingestMetrics.ok ? ingestMetrics.value[0] : null,
    ingestMetrics.ok ? ingestMetrics.value[1] : null,
    ingestionQueue,
    deps.config.INGESTION_QUEUE_MAX_WAITING,
    ingestMetrics.ok ? null : ingestMetrics.message,
  );
  const overall = overallStatus([
    machine.status,
    postgresStatus,
    clickhouseStatus,
    redisStatus,
    workerStatus,
    queueStatus,
    ingestion.status,
  ]);

  return {
    sampledAt: new Date().toISOString(),
    overall,
    machine,
    services: {
      api: { status: "healthy", latencyMs: 0, message: null },
      postgres: {
        status: postgresStatus,
        latencyMs: postgres.latencyMs,
        message: postgres.ok ? null : postgres.message,
        databaseBytes: postgres.ok ? postgres.value : null,
      },
      clickhouse: {
        status: clickhouseStatus,
        latencyMs: clickhouse.latencyMs,
        message: clickhouse.ok ? null : clickhouse.message,
        databaseBytes: clickhouse.ok ? clickhouse.value.databaseBytes : null,
        disks: clickhouseDisks,
      },
      redis: {
        status: redisStatus,
        latencyMs: redis.latencyMs,
        message: redis.ok ? null : redis.message,
        usedMemoryBytes: redis.ok ? redis.value.usedMemoryBytes : null,
        maxMemoryBytes:
          redis.ok && redis.value.maxMemoryBytes > 0 ? redis.value.maxMemoryBytes : null,
      },
      worker: {
        status: workerStatus,
        message: workerMessage(workers),
        activeInstances: workers.ok ? workers.value.length : 0,
        lastHeartbeatAt: workers.ok ? (workers.value[0] ?? null) : null,
      },
    },
    queueStatus: {
      status: queueStatus,
      message: queues.ok ? null : queues.message,
    },
    queues: queues.ok ? queues.value : [],
    ingestion,
  };
}

type IngestionThroughputProbe = Awaited<ReturnType<typeof queryIngestionThroughput>>;
type IngestionQueueHealth = NonNullable<SystemHealth["ingestion"]["queue"]>;

function ingestionHealth(
  throughput: IngestionThroughputProbe | null,
  rejected: Array<{ reason: string; count: number }> | null,
  queue: SystemQueueHealth | null,
  maxWaiting: number,
  unavailableMessage: string | null,
): SystemHealth["ingestion"] {
  if (throughput === null || rejected === null) {
    return {
      status: "unavailable",
      message: unavailableMessage ?? "Ingestion metrics are unavailable",
      lastEventAt: null,
      staleSeconds: null,
      spansLastHour: null,
      spansLast24h: null,
      activeProjects24h: null,
      queue: null,
      rejected: [],
    };
  }

  const now = Date.now();
  const staleSeconds =
    throughput.lastEventAt === null
      ? null
      : Math.max(0, Math.round((now - Date.parse(throughput.lastEventAt)) / 1_000));
  const ingestionQueue: IngestionQueueHealth | null = queue
    ? {
        waiting: queue.waiting,
        active: queue.active,
        delayed: queue.delayed,
        failed: queue.failed,
        maxWaiting: maxWaiting > 0 ? maxWaiting : null,
        oldestWaitingSeconds: queue.oldestWaitingSeconds,
      }
    : null;
  const rejectedTotal = rejected.reduce((sum, entry) => sum + entry.count, 0);
  const status = ingestionStatus(ingestionQueue, staleSeconds, throughput.spansLast24h);
  const message = ingestionMessage(
    status,
    ingestionQueue,
    staleSeconds,
    throughput.lastEventAt,
    rejectedTotal,
  );
  return {
    status,
    message,
    lastEventAt: throughput.lastEventAt,
    staleSeconds,
    spansLastHour: throughput.spansLastHour,
    spansLast24h: throughput.spansLast24h,
    activeProjects24h: throughput.activeProjects24h,
    queue: ingestionQueue,
    rejected,
  };
}

const OLDEST_WAITING_WARNING_SECONDS = 60;
const OLDEST_WAITING_CRITICAL_SECONDS = 300;
const STALE_WARNING_SECONDS = 3_600;
const INGEST_FAILED_CRITICAL_COUNT = 100;

function ingestionStatus(
  queue: IngestionQueueHealth | null,
  staleSeconds: number | null,
  spansLast24h: number,
): SystemHealth["ingestion"]["status"] {
  if (queue !== null) {
    if (
      queue.oldestWaitingSeconds !== null &&
      queue.oldestWaitingSeconds >= OLDEST_WAITING_CRITICAL_SECONDS
    ) {
      return "critical";
    }

    if (queue.failed >= INGEST_FAILED_CRITICAL_COUNT) return "critical";

    if (
      queue.oldestWaitingSeconds !== null &&
      queue.oldestWaitingSeconds >= OLDEST_WAITING_WARNING_SECONDS
    ) {
      return "warning";
    }
  }

  if (staleSeconds !== null && staleSeconds >= STALE_WARNING_SECONDS && spansLast24h > 0) {
    return "warning";
  }

  return "healthy";
}

function ingestionMessage(
  status: SystemHealth["ingestion"]["status"],
  queue: IngestionQueueHealth | null,
  staleSeconds: number | null,
  lastEventAt: string | null,
  rejectedTotal: number,
): string | null {
  if (queue !== null && queue.failed >= INGEST_FAILED_CRITICAL_COUNT) {
    return `${queue.failed} ingestion jobs have failed`;
  }

  if (
    queue !== null &&
    queue.oldestWaitingSeconds !== null &&
    queue.oldestWaitingSeconds >= OLDEST_WAITING_CRITICAL_SECONDS
  ) {
    return "Ingestion queue is backing up";
  }

  if (status === "warning" && staleSeconds !== null && staleSeconds >= STALE_WARNING_SECONDS) {
    return `No telemetry received in the last ${formatDuration(staleSeconds)}`;
  }

  if (lastEventAt === null) return "No telemetry received yet";

  if (rejectedTotal > 0) return `${rejectedTotal} ingestion requests rejected in the last 24h`;

  return null;
}

export function formatDuration(seconds: number): string {
  if (seconds >= 86_400) return `${Math.floor(seconds / 86_400)}d`;

  if (seconds >= 3_600) return `${Math.floor(seconds / 3_600)}h`;

  if (seconds >= 60) return `${Math.floor(seconds / 60)}m`;

  return `${seconds}s`;
}

type Probe<T> =
  | { ok: true; value: T; latencyMs: number }
  | { ok: false; message: string; latencyMs: null };

async function probe<T>(
  message: string,
  operation: (signal: AbortSignal) => Promise<T>,
): Promise<Probe<T>> {
  const startedAt = performance.now();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const value = await Promise.race([
      operation(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("Probe timed out"));
        }, PROBE_TIMEOUT_MS);
      }),
    ]);
    return { ok: true, value, latencyMs: Math.round((performance.now() - startedAt) * 10) / 10 };
  } catch {
    return { ok: false, message, latencyMs: null };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function probeMonitor(url: string | undefined): Promise<Probe<SystemMonitorSnapshot> | null> {
  if (url === undefined) return null;

  return probe("Machine metrics collector is unavailable", (signal) =>
    fetchMonitorSnapshot(url, signal),
  );
}

export async function fetchMonitorSnapshot(
  url: string,
  signal: AbortSignal = AbortSignal.timeout(PROBE_TIMEOUT_MS),
): Promise<SystemMonitorSnapshot> {
  const endpoint = new URL("snapshot", `${url.replace(/\/$/, "")}/`);
  const response = await fetch(endpoint, { signal });

  if (!response.ok) throw new Error("Monitor request failed");

  return systemMonitorSnapshotSchema.parse(await response.json());
}

function machineHealth(
  monitor: Probe<SystemMonitorSnapshot> | null,
  configured: boolean,
): SystemHealth["machine"] {
  if (!configured || monitor === null) {
    return {
      status: "not_configured",
      message: "Machine metrics are not configured",
      snapshot: null,
    };
  }

  if (!monitor.ok) return { status: "unavailable", message: monitor.message, snapshot: null };

  const disks = monitor.value.disks ?? [monitor.value.disk];
  const statuses = [
    monitor.value.cpu.usagePercent === null ? "healthy" : cpuStatus(monitor.value.cpu.usagePercent),
    memoryStatus(monitor.value.memory.usagePercent),
    ...disks.map((disk) => capacityStatus(disk.usagePercent)),
  ];
  return { status: highestStatus(statuses), message: null, snapshot: monitor.value };
}

export function cpuStatus(percent: number): SystemHealthOverallStatus {
  if (percent >= 95) return "critical";

  if (percent >= 85) return "warning";

  return "healthy";
}

export function memoryStatus(percent: number): SystemHealthOverallStatus {
  if (percent >= 90) return "critical";

  if (percent >= 80) return "warning";

  return "healthy";
}

export function capacityStatus(percent: number): SystemHealthOverallStatus {
  if (percent >= 90) return "critical";

  if (percent >= 80) return "warning";

  return "healthy";
}

function workerMessage(workers: Probe<readonly unknown[]>): string | null {
  if (!workers.ok) return workers.message;

  return workers.value.length === 0 ? "No active worker heartbeat" : null;
}

function overallStatus(statuses: SystemHealthStatus[]): SystemHealthOverallStatus {
  const normalized: SystemHealthStatus[] = [];
  for (const status of statuses) {
    if (status === "not_configured") continue;

    normalized.push(status === "unavailable" ? "warning" : status);
  }
  return highestStatus(normalized);
}

function highestStatus(statuses: SystemHealthStatus[]): SystemHealthOverallStatus {
  if (statuses.includes("critical")) return "critical";

  if (statuses.includes("warning") || statuses.includes("unavailable")) return "warning";

  return "healthy";
}

function capacity(totalBytes: number, availableBytes: number): SystemCapacity {
  const total = Math.max(0, totalBytes);
  const available = Math.min(total, Math.max(0, availableBytes));
  const used = total - available;
  return {
    totalBytes: total,
    usedBytes: used,
    availableBytes: available,
    usagePercent: total === 0 ? 0 : Math.round((used / total) * 1_000) / 10,
  };
}

function parseRedisMemory(value: string) {
  const fields = new Map<string, number>();
  for (const line of value.split("\n")) {
    const [key, raw] = line.trim().split(":");

    if (!key || !raw) continue;

    const parsed = Number(raw);

    if (Number.isFinite(parsed)) fields.set(key, parsed);
  }
  return {
    usedMemoryBytes: Math.max(0, fields.get("used_memory") ?? 0),
    maxMemoryBytes: Math.max(0, fields.get("maxmemory") ?? 0),
  };
}
