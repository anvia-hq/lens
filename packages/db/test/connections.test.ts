import { loadConfig } from "@lens/config";
import { describe, expect, it, vi } from "vitest";
import {
  type CreateClickHouseDependencies,
  createClickHouse,
  type CreatePostgresDependencies,
  createPostgres,
} from "../src/index.js";

describe("database connections", () => {
  it("applies configured PostgreSQL pool capacity", () => {
    const end = vi.fn();
    const postgresSpy = vi.fn(() => ({ end }));
    const drizzleSpy = vi.fn(() => ({}));

    createPostgres(loadConfig({ POSTGRES_MAX_CONNECTIONS: "4" }), {
      postgres: postgresSpy as unknown as CreatePostgresDependencies["postgres"],
      drizzle: drizzleSpy as unknown as CreatePostgresDependencies["drizzle"],
    });

    expect(postgresSpy).toHaveBeenCalledWith(expect.any(String), {
      max: 4,
      connect_timeout: 10,
      idle_timeout: 30,
    });
  });

  it("only applies enabled ClickHouse resource limits", () => {
    const createClientSpy = vi.fn((options) => options);

    createClickHouse(
      loadConfig({
        CLICKHOUSE_MAX_THREADS: "2",
        CLICKHOUSE_MAX_MEMORY_USAGE_BYTES: "536870912",
        CLICKHOUSE_MAX_BYTES_BEFORE_EXTERNAL_GROUP_BY: "268435456",
        CLICKHOUSE_MAX_BYTES_BEFORE_EXTERNAL_SORT: "134217728",
      }),
      {
        createClient: createClientSpy as unknown as CreateClickHouseDependencies["createClient"],
      },
    );

    expect(createClientSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        clickhouse_settings: expect.objectContaining({
          max_threads: 2,
          max_memory_usage: "536870912",
          max_bytes_before_external_group_by: "268435456",
          max_bytes_before_external_sort: "134217728",
        }),
      }),
    );
  });

  it("leaves ClickHouse limits unset by default", () => {
    const createClientSpy = vi.fn((options) => options);

    createClickHouse(loadConfig({}), {
      createClient: createClientSpy as unknown as CreateClickHouseDependencies["createClient"],
    });

    const options = createClientSpy.mock.calls[0]?.[0];
    expect(options?.clickhouse_settings).not.toHaveProperty("max_threads");
    expect(options?.clickhouse_settings).not.toHaveProperty("max_memory_usage");
  });
});
