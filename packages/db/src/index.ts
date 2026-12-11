import { type ClickHouseClient, type ClickHouseSettings, createClient } from "@clickhouse/client";
import { type LensConfig, loadConfig } from "@lens/config";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema.js";

export type { ClickHouseClient } from "@clickhouse/client";

export type LensPostgres = PostgresJsDatabase<typeof schema>;

export type PostgresConnection = {
  db: LensPostgres;
  sql: Sql;
  close: () => Promise<void>;
};

export type CreatePostgresDependencies = {
  postgres: typeof postgres;
  drizzle: typeof drizzle;
};

const defaultCreatePostgresDependencies: CreatePostgresDependencies = {
  postgres,
  drizzle,
};

export function createPostgres(
  config: LensConfig = loadConfig(),
  deps: Partial<CreatePostgresDependencies> = {},
): PostgresConnection {
  const resolvedDeps: CreatePostgresDependencies = {
    ...defaultCreatePostgresDependencies,
    ...deps,
  };
  const sql = resolvedDeps.postgres(config.POSTGRES_URL, {
    max: config.POSTGRES_MAX_CONNECTIONS,
    connect_timeout: 10,
    idle_timeout: 30,
  });
  return {
    db: resolvedDeps.drizzle(sql, { schema }),
    sql,
    close: () => sql.end(),
  };
}

export type CreateClickHouseDependencies = {
  createClient: typeof createClient;
};

const defaultCreateClickHouseDependencies: CreateClickHouseDependencies = {
  createClient,
};

export function createClickHouse(
  config: LensConfig = loadConfig(),
  deps: Partial<CreateClickHouseDependencies> = {},
): ClickHouseClient {
  const resolvedDeps: CreateClickHouseDependencies = {
    ...defaultCreateClickHouseDependencies,
    ...deps,
  };
  const clickhouseSettings: ClickHouseSettings = {
    date_time_input_format: "best_effort",
    output_format_json_quote_64bit_integers: 0,
  };

  if (config.CLICKHOUSE_MAX_THREADS > 0) {
    clickhouseSettings.max_threads = config.CLICKHOUSE_MAX_THREADS;
  }

  if (config.CLICKHOUSE_MAX_MEMORY_USAGE_BYTES > 0) {
    clickhouseSettings.max_memory_usage = String(config.CLICKHOUSE_MAX_MEMORY_USAGE_BYTES);
  }

  if (config.CLICKHOUSE_MAX_BYTES_BEFORE_EXTERNAL_GROUP_BY > 0) {
    clickhouseSettings.max_bytes_before_external_group_by = String(
      config.CLICKHOUSE_MAX_BYTES_BEFORE_EXTERNAL_GROUP_BY,
    );
  }

  if (config.CLICKHOUSE_MAX_BYTES_BEFORE_EXTERNAL_SORT > 0) {
    clickhouseSettings.max_bytes_before_external_sort = String(
      config.CLICKHOUSE_MAX_BYTES_BEFORE_EXTERNAL_SORT,
    );
  }

  return resolvedDeps.createClient({
    url: config.CLICKHOUSE_URL,
    database: config.CLICKHOUSE_DATABASE,
    username: config.CLICKHOUSE_USERNAME,
    password: config.CLICKHOUSE_PASSWORD,
    clickhouse_settings: clickhouseSettings,
  });
}

export * from "./alert-channel-migration.js";
export * from "./alert-channel-store.js";
export * from "./alert-secrets.js";
export * from "./alert-measurement.js";
export * from "./alert-store.js";
export * from "./cursor.js";
export * from "./data-deletion-store.js";
export * from "./evaluation-dataset-store.js";
export * from "./evaluation-run-store.js";
export * from "./evaluation-store.js";
export * from "./ingestion-health-store.js";
export * from "./insights-store.js";
export * from "./job-outbox-store.js";
export * from "./managed-dataset-store.js";
export * from "./metrics-store.js";
export * from "./model-costs.js";
export * from "./prompt-store.js";
export * from "./project-lifecycle.js";
export * from "./quality-gate-store.js";
export * from "./schema.js";
export * from "./system-health-store.js";
export {
  deleteProjectTelemetry,
  getSession,
  getSpan,
  getTrace,
  getTraceExpiration,
  getTraceSummary,
  getUser,
  insertSpans,
  listRunFacets,
  listRuns,
  listSessionFacets,
  listSessions,
  listTraceFacets,
  listTraces,
  listTracesByIds,
  listUsers,
  materializeTrace,
  reconcileProjectRetention,
} from "./telemetry-store.js";
