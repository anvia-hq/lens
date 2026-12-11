import type { ProjectInsights } from "@lens/contracts";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInsightsRouter } from "../src/modules/insights/router.js";
import type { ApiDependencies, AppEnv } from "../src/utils/types.js";

const mocks = {
  requireProjectAccess: vi.fn(),
  fetchProjectInsights: vi.fn(),
};

function makeApp() {
  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    c.set("session", { user: { id: "user-1" } } as NonNullable<AppEnv["Variables"]["session"]>);
    await next();
  });
  app.route(
    "/projects",
    createInsightsRouter(
      {
        postgres: { db: {} },
        clickhouse: {},
      } as unknown as ApiDependencies,
      {
        requireProjectAccess: mocks.requireProjectAccess as never,
        fetchProjectInsights: mocks.fetchProjectInsights as never,
      },
    ),
  );
  return app;
}

describe("insights router", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireProjectAccess.mockResolvedValue({ role: "owner" });
  });

  it("returns 404 when project access is denied", async () => {
    mocks.requireProjectAccess.mockResolvedValue(undefined);
    const app = makeApp();

    const response = await app.request("/projects/project-1/insights");

    expect(response.status).toBe(404);
    expect(mocks.fetchProjectInsights).not.toHaveBeenCalled();
  });

  it("returns 400 for an unsupported range preset", async () => {
    const app = makeApp();

    const response = await app.request("/projects/project-1/insights?range=90d");

    expect(response.status).toBe(400);
    expect(mocks.fetchProjectInsights).not.toHaveBeenCalled();
  });

  it("returns project insights and forwards the request AbortSignal", async () => {
    const payload: ProjectInsights = {
      range: {
        preset: "7d",
        from: "2026-12-04T12:00:00.000Z",
        to: "2026-12-11T12:00:00.000Z",
        previousFrom: "2026-11-27T12:00:00.000Z",
        previousTo: "2026-12-04T12:00:00.000Z",
      },
      scannedTraces: 12,
      scannedSpans: 48,
      summary: { total: 0, high: 0, medium: 0, low: 0, affectedTraces: 0 },
      items: [],
      lastEventAt: "2026-12-11T11:55:00.000Z",
    };
    mocks.fetchProjectInsights.mockResolvedValue(payload);
    const app = makeApp();

    const response = await app.request("/projects/project-1/insights?range=7d");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(payload);
    expect(mocks.fetchProjectInsights).toHaveBeenCalledWith(
      expect.anything(),
      "project-1",
      "7d",
      expect.any(AbortSignal),
    );
  });
});
