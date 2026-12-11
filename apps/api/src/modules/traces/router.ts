import { createHash } from "node:crypto";
import { traceReviewInputSchema } from "@lens/contracts";
import type { Context } from "hono";
import { Hono } from "hono";
import { apiError, jsonInput, queryInput, requiredSession } from "../../middleware/http.js";
import { requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { recordHumanReviewAlert } from "../alerts/events.js";
import { traceQuerySchema } from "./schema.js";
import {
  type TracesServiceOverrides,
  fetchSpan,
  fetchTrace,
  fetchTraceFacets,
  fetchTraces,
  saveTraceReview,
} from "./service.js";

export type TracesRouterOverrides = {
  requireProjectAccess?: typeof requireProjectAccess;
  service?: TracesServiceOverrides;
};

export const createTracesRouter = (deps: ApiDependencies, overrides?: TracesRouterOverrides) => {
  const checkAccess = overrides?.requireProjectAccess ?? requireProjectAccess;
  return new Hono<AppEnv>()
    .get("/:projectId/traces", queryInput(traceQuerySchema), async (c) => {
      const projectId = c.req.param("projectId");
      const access = await checkAccess(deps.postgres.db, projectId, requiredSession(c).user.id);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      const parsed = c.req.valid("query");
      const page = await fetchTraces(deps, projectId, parsed);
      return c.json(page);
    })
    .get("/:projectId/traces/facets", queryInput(traceQuerySchema), async (c) => {
      const projectId = c.req.param("projectId");
      const access = await checkAccess(deps.postgres.db, projectId, requiredSession(c).user.id);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      const parsed = c.req.valid("query");
      return c.json(await fetchTraceFacets(deps, projectId, parsed));
    })
    .get("/:projectId/traces/:traceId", async (c) => {
      const startedAt = performance.now();
      const projectId = c.req.param("projectId");
      const access = await checkAccess(deps.postgres.db, projectId, requiredSession(c).user.id);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      const trace = await fetchTrace(deps, projectId, c.req.param("traceId"), overrides?.service);

      if (trace === undefined) return apiError(c, 404, "not_found", "Trace not found");

      const body = JSON.stringify(trace);
      deps.logger.info(
        {
          projectId,
          traceId: trace.summary.traceId,
          spanCount: trace.spans.length,
          responseBytes: Buffer.byteLength(body),
          loadDurationMs: Math.round((performance.now() - startedAt) * 100) / 100,
        },
        "trace detail loaded",
      );
      return cachedJson(c, body);
    })
    .get("/:projectId/traces/:traceId/spans/:spanId", async (c) => {
      const projectId = c.req.param("projectId");
      const access = await checkAccess(deps.postgres.db, projectId, requiredSession(c).user.id);

      if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

      const span = await fetchSpan(deps, projectId, c.req.param("traceId"), c.req.param("spanId"));
      return span === undefined
        ? apiError(c, 404, "not_found", "Span not found")
        : cachedJson(c, JSON.stringify(span));
    })
    .put(
      "/:projectId/traces/:traceId/review",
      jsonInput(traceReviewInputSchema, "invalid_review", "Invalid trace review"),
      async (c) => {
        const projectId = c.req.param("projectId");
        const session = requiredSession(c);
        const access = await checkAccess(deps.postgres.db, projectId, session.user.id);

        if (access === undefined) return apiError(c, 404, "not_found", "Project not found");

        const input = c.req.valid("json");
        const traceId = c.req.param("traceId");
        const outcome = await saveTraceReview(deps, projectId, traceId, input, {
          id: session.user.id,
          name: session.user.name,
        });

        if (outcome.status === "not_found") return apiError(c, 404, "not_found", "Trace not found");

        if (outcome.status === "project_deleting") {
          return apiError(c, 409, "project_deleting", "Project deletion is in progress");
        }

        await recordHumanReviewAlert(
          deps.postgres,
          deps.queues,
          deps.logger,
          outcome.trace,
          outcome.result,
        ).catch((error: unknown) =>
          deps.logger.warn({ err: error, projectId, traceId }, "failed to record review alert"),
        );
        return c.json(outcome.result);
      },
    );
};

export function cachedJson(c: Context<AppEnv>, body: string): Response {
  const tag = `"${createHash("sha256").update(body).digest("base64url")}"`;
  c.header("Cache-Control", "private, no-cache");
  c.header("ETag", tag);
  const requestedTags = c.req
    .header("If-None-Match")
    ?.split(",")
    .map((value) => value.trim().replace(/^W\//, ""));

  if (requestedTags?.includes(tag) || requestedTags?.includes("*")) return c.body(null, 304);

  return c.body(body, 200, { "Content-Type": "application/json; charset=UTF-8" });
}
