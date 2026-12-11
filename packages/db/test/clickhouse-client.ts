import type { ClickHouseClient } from "@clickhouse/client";

export function clickHouseClient(methods: {
  command?: unknown;
  insert?: unknown;
  query?: unknown;
}): ClickHouseClient {
  const client: unknown = methods;
  return client as ClickHouseClient;
}
