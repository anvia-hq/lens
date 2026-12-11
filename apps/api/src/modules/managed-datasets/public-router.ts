import { Hono } from "hono";
import { apiError } from "../../middleware/http.js";
import { enforcePublicApiRateLimit } from "../../middleware/rate-limit.js";
import { parseBasicAuthorization } from "../../utils/security.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { authenticateIngestionKey, recordProjectKeyUsage } from "../ingestion/services.js";
import { fetchPublishedManagedDataset } from "./service.js";

export const createPublicDatasetsRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>().get("/:name", async (c) => {
    const credentials = parseBasicAuthorization(c.req.header("authorization"));

    if (credentials === undefined) {
      c.header("WWW-Authenticate", 'Basic realm="Lens datasets"');
      return apiError(c, 401, "unauthorized", "Lens public and secret keys are required");
    }

    const key = await authenticateIngestionKey(
      deps.postgres.db,
      credentials.publicKey,
      credentials.secretKey,
      deps.config.INGESTION_KEY_PEPPER,
    );

    if (key === undefined || key.project.state !== "active") {
      return apiError(c, 401, "unauthorized", "Invalid or revoked project key");
    }

    const rateLimited = await enforcePublicApiRateLimit(c, deps, key.project.id);

    if (rateLimited !== undefined) return rateLimited;

    const name = c.req.param("name").trim();
    const version = c.req.query("version")?.trim() || undefined;
    const dataset = await fetchPublishedManagedDataset(deps, key.project.id, name, version);

    if (dataset === undefined) {
      return apiError(c, 404, "not_found", "Published dataset version not found");
    }

    const page = positiveInteger(c.req.query("page"), 1);
    const limit = Math.min(100, positiveInteger(c.req.query("limit"), 50));
    const totalItems = dataset.items.length;
    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);
    const start = (page - 1) * limit;
    recordProjectKeyUsage(deps, key.apiKeyId, key.project.id);
    const payload: {
      name: string;
      version: string;
      description?: string;
      metadata?: typeof dataset.dataset.metadata;
      items: typeof dataset.items;
      meta: { page: number; limit: number; totalItems: number; totalPages: number };
    } = {
      name: dataset.dataset.name,
      version: dataset.version,
      items: dataset.items.slice(start, start + limit),
      meta: { page, limit, totalItems, totalPages },
    };

    if (dataset.dataset.description !== null) {
      payload.description = dataset.dataset.description;
    }

    if (Object.keys(dataset.dataset.metadata).length > 0) {
      payload.metadata = dataset.dataset.metadata;
    }

    return c.json(payload);
  });

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
