import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  projectAdmin,
  projectKey,
  projectMember,
  workspaceAdmin,
  workspaceMember,
} from "../src/middleware/access.js";
import { jsonInput } from "../src/middleware/http.js";
import type { ApiDependencies, AppEnv } from "../src/utils/types.js";

const deps = {
  config: { INGESTION_KEY_PEPPER: "pepper", OTLP_RATE_LIMIT_PER_MINUTE: 600 },
  postgres: { db: {} },
  redis: {
    multi: () => ({
      incr: () => ({ expire: () => ({ exec: async () => [[null, 1]] }) }),
    }),
  },
  logger: { warn: vi.fn() },
} as unknown as ApiDependencies;

function appWithSession() {
  return new Hono<AppEnv>().use("*", async (c, next) => {
    c.set("session", { user: { id: "user" } } as NonNullable<AppEnv["Variables"]["session"]>);
    await next();
  });
}

const projectAccess = (role?: string) =>
  vi.fn(async () =>
    role === undefined ? undefined : { project: { id: "project" }, role },
  ) as never;
const membership = (role?: string) =>
  vi.fn(async () =>
    role === undefined ? undefined : { organization: { id: "org" }, membership: { role } },
  ) as never;

describe("project access middleware", () => {
  it.each([
    [undefined, 404, 404],
    ["member", 200, 403],
    ["admin", 200, 200],
    ["owner", 200, 200],
  ])("answers a %s with %i for reads and %i for admin routes", async (role, read, admin) => {
    const app = appWithSession()
      .get("/:projectId/read", projectMember(deps, projectAccess(role)), (c) =>
        c.json(c.get("access").project.id),
      )
      .get("/:projectId/admin", projectAdmin(deps, projectAccess(role)), (c) =>
        c.json(c.get("access").project.id),
      );

    expect((await app.request("/project/read")).status).toBe(read);
    expect((await app.request("/project/admin")).status).toBe(admin);
  });

  it("checks access before validating the body", async () => {
    const app = appWithSession().post(
      "/:projectId",
      projectAdmin(deps, projectAccess()),
      jsonInput(z.object({ name: z.string() }), "invalid", "Invalid"),
      (c) => c.json(c.req.valid("json")),
    );

    expect((await app.request("/project", { method: "POST", body: "{}" })).status).toBe(404);
  });
});

describe("workspace access middleware", () => {
  it.each([
    [undefined, 403, 403],
    ["member", 200, 403],
    ["admin", 200, 200],
  ])("answers a %s with %i for reads and %i for admin routes", async (role, read, admin) => {
    const app = appWithSession()
      .get("/read", workspaceMember(deps, membership(role)), (c) => c.json(c.get("workspace")))
      .get("/admin", workspaceAdmin(deps, membership(role)), (c) => c.json(c.get("workspace")));

    expect((await app.request("/read")).status).toBe(read);
    expect((await app.request("/admin")).status).toBe(admin);
  });
});

describe("project key middleware", () => {
  const request = (state: string | undefined, authorization?: string) => {
    const authenticate = vi.fn(async () =>
      state === undefined ? undefined : { apiKeyId: "key", project: { id: "project", state } },
    ) as never;
    return new Hono<AppEnv>()
      .get("/", projectKey(deps, "Lens test", authenticate), (c) =>
        c.json(c.get("projectKey").project.id),
      )
      .request("/", authorization === undefined ? {} : { headers: { authorization } });
  };
  const credentials = `Basic ${Buffer.from("public:secret").toString("base64")}`;

  it("asks for credentials", async () => {
    const response = await request("active");
    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe('Basic realm="Lens test"');
  });

  it.each([
    [undefined, 401],
    ["deleting", 401],
    ["active", 200],
  ])("answers a key whose project is %s with %i", async (state, status) => {
    expect((await request(state, credentials)).status).toBe(status);
  });
});
