import { createHmac } from "node:crypto";
import { loadConfig } from "@lens/config";
import { hashPassword } from "better-auth/crypto";
import { getTableName } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { account, managedDataset } from "../src/schema.js";
import { runSeed, type SeedDependencies } from "../src/seed-runner.js";

type RecordedInsert = {
  table: string;
  values: Record<string, unknown>;
  conflict: "nothing" | "update" | "none";
  set?: Record<string, unknown>;
};

const recorded: RecordedInsert[] = [];
let accountRows: { id: string; password?: string | null }[] = [];
let apiKeyRows: {
  id: string;
  publicKey?: string;
  secretHash?: string;
  revokedAt?: Date | null;
}[] = [];

let mockInsertSpans: () => Promise<void> = async () => {};
let managedDatasetRows: { id: string }[] = [];
const evaluationInserts = { runs: 0, results: 0 };

function createSeedDeps(): SeedDependencies {
  const select = () => ({
    from: (table: object) => ({
      where: () => ({
        limit: async () => {
          if (table === account) return accountRows;

          if (table === managedDataset) return managedDatasetRows;

          return apiKeyRows;
        },
      }),
    }),
  });
  const tx = {
    select,

    insert: (table: object) => ({
      values: (values: Record<string, unknown>) => {
        const entry: RecordedInsert = {
          table: getTableName(table as never),
          values,
          conflict: "none",
        };
        recorded.push(entry);
        return Object.assign(Promise.resolve(), {
          returning: async () => [{ id: `${entry.table}-id` }],
          onConflictDoNothing: () => {
            entry.conflict = "nothing";
            return Promise.resolve();
          },
          onConflictDoUpdate: (options: { set: Record<string, unknown> }) => {
            entry.conflict = "update";
            entry.set = options.set;
            return Promise.resolve();
          },
        });
      },
    }),
  };
  const db = {
    select,
    transaction: async (callback: (tx: unknown) => Promise<void>) => callback(tx),
  };
  return {
    createPostgres: (() => ({
      db,
      sql: {},
      close: async () => {},
    })) as unknown as SeedDependencies["createPostgres"],
    createClickHouse: (() => ({
      command: async () => {},
      close: async () => {},
    })) as unknown as SeedDependencies["createClickHouse"],
    insertSpans: ((...args: unknown[]) =>
      mockInsertSpans(...(args as []))) as unknown as SeedDependencies["insertSpans"],
    materializeTrace: (async () => {}) as unknown as SeedDependencies["materializeTrace"],
    insertEvaluationRuns: (async (_client: unknown, runs: unknown[]) => {
      evaluationInserts.runs += runs.length;
    }) as unknown as SeedDependencies["insertEvaluationRuns"],
    insertEvaluations: (async (_client: unknown, results: unknown[]) => {
      evaluationInserts.results += results.length;
    }) as unknown as SeedDependencies["insertEvaluations"],
    queryMetrics: (async () => ({
      current: { traces: 1, spans: 2, errors: 0 },
    })) as unknown as SeedDependencies["queryMetrics"],
  };
}

function runTestSeed(nodeEnv: "development" | "production" = "development") {
  return runSeed(testConfig(nodeEnv), createSeedDeps());
}

function testConfig(nodeEnv: "development" | "production" = "development") {
  return loadConfig({
    NODE_ENV: nodeEnv,
    BETTER_AUTH_SECRET: "test-better-auth-secret-with-32-chars",
    INGESTION_KEY_PEPPER: "test-ingestion-pepper",
    LENS_ALERT_SECRET_KEY: "test:MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
    LOG_LEVEL: "error",
  });
}

beforeEach(() => {
  recorded.length = 0;
  accountRows = [];
  apiKeyRows = [];
  mockInsertSpans = async () => {};
  managedDatasetRows = [];
  evaluationInserts.runs = 0;
  evaluationInserts.results = 0;
  delete process.env.LENS_ALLOW_SEED;
  delete process.env.LENS_SEED_DEMO_PASSWORD;
  delete process.env.LENS_SEED_DEMO_SECRET_KEY;
  vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("demo seed guard", () => {
  it("refuses to run in production without an explicit opt-in", async () => {
    await expect(runTestSeed("production")).rejects.toThrow(
      /Refusing to run the demo seed in production.*LENS_ALLOW_SEED=1/,
    );
    expect(recorded).toHaveLength(0);
  });

  it("runs in production with LENS_ALLOW_SEED=1", async () => {
    process.env.LENS_ALLOW_SEED = "1";
    const credentials = await runTestSeed("production");

    expect(credentials.email).toBe("demo@lens.local");
    expect(credentials.password).toMatch(/^lens-demo-/);
    expect(credentials.publicKey).toMatch(/^pk-lens-demo-/);
    expect(credentials.secretKey).toMatch(/^sk-lens-demo-/);
  });

  it("runs outside production without the opt-in", async () => {
    const credentials = await runTestSeed("development");

    expect(credentials.password).not.toBeNull();
    expect(credentials.secretKey).not.toBeNull();
  });
});

describe("demo seed credentials", () => {
  it("creates fresh random credentials and never rotates them on conflict", async () => {
    const first = await runTestSeed();

    expect(first.password).not.toBeNull();
    expect(first.secretKey).not.toBeNull();
    expect(first.password).not.toContain("LensDemo2026!");

    const accountInsert = recorded.find((entry) => entry.table === "accounts");
    expect(accountInsert?.conflict).toBe("nothing");
    expect(accountInsert?.values).toMatchObject({ password: expect.any(String) });

    const keyInsert = recorded.find((entry) => entry.table === "project_api_keys");
    expect(keyInsert?.conflict).toBe("nothing");
    expect(keyInsert?.values).toMatchObject({
      publicKey: first.publicKey,
      secretHash: createHmac("sha256", "test-ingestion-pepper")
        .update(first.secretKey ?? "")
        .digest("hex"),
    });

    const authTables = new Set(["accounts", "project_api_keys"]);
    for (const entry of recorded.filter((candidate) => authTables.has(candidate.table))) {
      expect(entry.conflict).toBe("nothing");
      expect(entry.set).toBeUndefined();
    }

    recorded.length = 0;
    accountRows = [{ id: "seed-account-demo" }];
    apiKeyRows = [{ id: "22222222-2222-4222-8222-222222222222" }];
    const second = await runTestSeed();

    expect(second).toEqual({
      email: "demo@lens.local",
      password: null,
      publicKey: null,
      secretKey: null,
    });
    const rerunAccount = recorded.find((entry) => entry.table === "accounts");
    expect(rerunAccount?.conflict).toBe("nothing");
    expect(rerunAccount?.values).not.toHaveProperty("password");
    expect(recorded.some((entry) => entry.table === "project_api_keys")).toBe(false);
  });

  it("warns about previously published credentials without rotating them", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const legacyPasswordHash = await hashPassword("LensDemo2026!");
      accountRows = [{ id: "seed-account-demo", password: legacyPasswordHash }];
      apiKeyRows = [
        {
          id: "22222222-2222-4222-8222-222222222222",
          publicKey: "pk-lens-demo-production-agents",
          secretHash: createHmac("sha256", "test-ingestion-pepper")
            .update("sk-lens-demo-4Yp9Xq7Wm2Ns8Kd5Rt3Vh6Bj1Lc0ZaEeFuGiPoUyQ")
            .digest("hex"),
        },
      ];

      const credentials = await runTestSeed();

      expect(credentials).toEqual({
        email: "demo@lens.local",
        password: null,
        publicKey: null,
        secretKey: null,
      });
      expect(recorded.some((entry) => entry.table === "project_api_keys")).toBe(false);
      const rerunAccount = recorded.find((entry) => entry.table === "accounts");
      expect(rerunAccount?.values).not.toHaveProperty("password");
      const warnings = warn.mock.calls.map((call) => String(call[0])).join("\n");
      expect(warnings).toContain("previously published demo password");
      expect(warnings).toContain("previously published key material");

      warn.mockClear();
      recorded.length = 0;
      accountRows = [{ id: "seed-account-demo", password: await hashPassword("rotated") }];
      apiKeyRows = [
        {
          id: "22222222-2222-4222-8222-222222222222",
          publicKey: "pk-fresh",
          revokedAt: null,
        },
      ];
      await runTestSeed();
      expect(warn).not.toHaveBeenCalled();

      warn.mockClear();
      recorded.length = 0;
      apiKeyRows = [
        {
          id: "22222222-2222-4222-8222-222222222222",
          publicKey: "pk-lens-demo-production-agents",
          revokedAt: new Date("2026-09-01T00:00:00.000Z"),
        },
      ];
      await runTestSeed();
      expect(warn).not.toHaveBeenCalled();
      expect(recorded.some((entry) => entry.table === "project_api_keys")).toBe(false);
    } finally {
      warn.mockRestore();
    }
  });

  it("uses caller-supplied credentials when provided", async () => {
    process.env.LENS_SEED_DEMO_PASSWORD = "operator-chosen-password";
    process.env.LENS_SEED_DEMO_SECRET_KEY = "operator-chosen-secret";

    const credentials = await runTestSeed();

    expect(credentials.password).toBe("operator-chosen-password");
    expect(credentials.secretKey).toBe("operator-chosen-secret");
    const keyInsert = recorded.find((entry) => entry.table === "project_api_keys");
    expect(keyInsert?.values).toMatchObject({
      secretHash: createHmac("sha256", "test-ingestion-pepper")
        .update("operator-chosen-secret")
        .digest("hex"),
    });
  });

  it("treats a blank caller-supplied password as unset", async () => {
    process.env.LENS_SEED_DEMO_PASSWORD = "   ";

    const credentials = await runTestSeed();

    expect(credentials.password).toMatch(/^lens-demo-/);
  });

  it("prints fresh secrets only on the run that creates them", async () => {
    const logs: string[] = [];
    vi.spyOn(console, "log").mockImplementation((message: string) => {
      logs.push(message);
    });

    await runTestSeed();
    expect(logs.some((line) => line.includes("(generated for this seed run only)"))).toBe(true);

    logs.length = 0;
    accountRows = [{ id: "seed-account-demo" }];
    apiKeyRows = [{ id: "22222222-2222-4222-8222-222222222222" }];
    await runTestSeed();
    expect(logs.some((line) => line.includes("(generated for this seed run only)"))).toBe(false);
    expect(logs.some((line) => line.includes("unchanged"))).toBe(true);
  });

  it("surfaces fresh credentials even when later steps fail", async () => {
    const logs: string[] = [];
    vi.spyOn(console, "log").mockImplementation((message: string) => {
      logs.push(message);
    });

    const failure = new Error("clickhouse down");
    const previousInsertSpans = mockInsertSpans;
    mockInsertSpans = async () => {
      throw failure;
    };
    try {
      await expect(runTestSeed()).rejects.toBe(failure);
      expect(logs.some((line) => line.includes("(generated for this seed run only)"))).toBe(true);
      const accountInsert = recorded.find((entry) => entry.table === "accounts");
      expect(accountInsert?.values).toMatchObject({ password: expect.any(String) });
      expect(recorded.find((entry) => entry.table === "project_api_keys")?.conflict).toBe(
        "nothing",
      );
    } finally {
      mockInsertSpans = previousInsertSpans;
    }
  });

  it("ships no hardcoded demo credential values", async () => {
    await runTestSeed();
    const printed = vi
      .mocked(console.log)
      .mock.calls.map((call) => String(call[0]))
      .join("\n");

    expect(printed).not.toContain("LensDemo2026!");
    expect(printed).not.toContain("pk-lens-demo-production-agents");
    expect(printed).not.toContain("4Yp9Xq7Wm2Ns8Kd5Rt3Vh6Bj1Lc0ZaEeFuGiPoUyQ");
  });
});

describe("demo seed evaluations", () => {
  it("seeds experiment runs, upserts quality gates and creates the managed dataset once", async () => {
    await runTestSeed();

    expect(evaluationInserts.runs).toBeGreaterThan(0);
    expect(evaluationInserts.results).toBeGreaterThan(evaluationInserts.runs);
    const gates = recorded.filter((entry) => entry.table === "quality_gates");
    expect(gates.length).toBeGreaterThan(0);
    expect(gates.every((entry) => entry.conflict === "update")).toBe(true);
    expect(recorded.filter((entry) => entry.table === "managed_datasets")).toHaveLength(1);
    expect(recorded.filter((entry) => entry.table === "managed_dataset_versions")).toHaveLength(2);

    recorded.length = 0;
    managedDatasetRows = [{ id: "existing-dataset" }];
    await runTestSeed();
    expect(recorded.some((entry) => entry.table.startsWith("managed_dataset"))).toBe(false);
  });
});
