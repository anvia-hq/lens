import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { createEvaluationRunsRouter } from "../src/modules/evaluation-runs/router.js";
import type { ApiDependencies, AppEnv } from "../src/utils/types.js";

const gateId = "30000000-0000-4000-8000-000000000001";
const run = { status: "completed", suiteName: "suite", environment: "test" };

describe("evaluation run comparison", () => {
  it("evaluates a failing gate without recording an alert", async () => {
    const db = { select: vi.fn(), insert: vi.fn(), update: vi.fn() };
    const dispatch = vi.fn();
    const warn = vi.fn();
    const deps = {
      postgres: { db },
      clickhouse: {},
      queues: { dispatch: { add: dispatch } },
      logger: { warn },
    } as unknown as ApiDependencies;
    const app = new Hono<AppEnv>();
    app.use("*", async (c, next) => {
      c.set("session", { user: { id: "user" } } as NonNullable<AppEnv["Variables"]["session"]>);
      await next();
    });
    app.route(
      "/projects",
      createEvaluationRunsRouter(deps, {
        requireProjectAccess: vi.fn(async () => ({
          project: { id: "project" },
          role: "member",
        })) as never,
        check: {
          compareEvaluationRuns: vi.fn(async () => ({ candidate: run, baseline: run })) as never,
          getQualityGate: vi.fn(async () => ({
            id: gateId,
            suiteName: "suite",
            environment: "test",
          })) as never,
          evaluateQualityGate: vi.fn(() => ({ verdict: "fail" })) as never,
        },
      }),
    );

    const response = await app.request(
      `/projects/project/evaluation-runs/compare?candidateRunId=a&baselineRunId=b&gateId=${gateId}`,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ gate: { verdict: "fail" } });
    expect(db.select).not.toHaveBeenCalled();
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.update).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});
