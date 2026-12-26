import { Hono } from "hono";
import { apiError } from "../../middleware/http.js";
import type { ApiMetrics } from "../../utils/metrics.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import {
  type IngestionPipelineOverrides,
  type IngestionSignal,
  ingestTelemetry,
} from "./pipeline.js";

export const createOtlpRouter = (
  deps: ApiDependencies,
  metrics: ApiMetrics,
  signal: IngestionSignal,
  overrides?: IngestionPipelineOverrides,
) =>
  new Hono<AppEnv>().post("/", async (c) => {
    const outcome = await ingestTelemetry(deps, metrics, signal, c.req.raw, overrides);

    if (!outcome.ok) {
      for (const [name, value] of Object.entries(outcome.headers ?? {})) c.header(name, value);
      return apiError(c, outcome.status, outcome.code, outcome.message);
    }

    return new Response(outcome.body as BodyInit, {
      status: 200,
      headers: { "Content-Type": outcome.contentType },
    });
  });
