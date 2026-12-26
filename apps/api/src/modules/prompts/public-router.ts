import { promptDeploymentQuerySchema } from "@lens/contracts";
import { Hono } from "hono";
import { projectKey } from "../../middleware/access.js";
import { apiError } from "../../middleware/http.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { authenticateIngestionKey, recordProjectKeyUsage } from "../ingestion/services.js";
import { fetchPromptDeployment } from "./service.js";

export type PublicPromptsRouterOverrides = {
  authenticateIngestionKey?: typeof authenticateIngestionKey;
  recordProjectKeyUsage?: typeof recordProjectKeyUsage;
};

export const createPublicPromptsRouter = (
  deps: ApiDependencies,
  overrides?: PublicPromptsRouterOverrides,
) => {
  const authenticateKey = overrides?.authenticateIngestionKey ?? authenticateIngestionKey;
  const recordUsage = overrides?.recordProjectKeyUsage ?? recordProjectKeyUsage;
  return new Hono<AppEnv>().get(
    "/:name",
    projectKey(deps, "Lens prompts", authenticateKey),
    async (c) => {
      const key = c.get("projectKey");
      const query = promptDeploymentQuerySchema.safeParse(c.req.query());

      if (!query.success) {
        return apiError(
          c,
          400,
          "invalid_selector",
          "Specify either a nonblank label or a positive safe integer version",
        );
      }

      const deployment = await fetchPromptDeployment(
        deps,
        key.project.id,
        c.req.param("name"),
        query.data,
      );

      if (deployment === undefined) {
        return apiError(c, 404, "not_found", "Prompt not found");
      }

      if (deployment === "no_deployment") {
        return apiError(c, 404, "not_deployed", "No prompt version is deployed under this label");
      }

      if (deployment === "unknown_version") {
        return apiError(c, 404, "unknown_version", "Prompt version not found");
      }

      recordUsage(deps, key.apiKeyId, key.project.id);
      return c.json(deployment);
    },
  );
};
