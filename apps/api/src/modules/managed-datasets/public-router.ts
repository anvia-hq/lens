import { Hono } from "hono";
import { projectKey } from "../../middleware/access.js";
import { apiError } from "../../middleware/http.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { recordProjectKeyUsage } from "../ingestion/services.js";
import { fetchPublishedManagedDataset } from "./service.js";

export const createPublicDatasetsRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>().get("/:name", projectKey(deps, "Lens datasets"), async (c) => {
    const key = c.get("projectKey");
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
