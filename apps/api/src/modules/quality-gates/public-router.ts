import { qualityGateCheckInputSchema } from "@lens/contracts";
import { Hono } from "hono";
import { apiError, jsonInput } from "../../middleware/http.js";
import { enforcePublicApiRateLimit } from "../../middleware/rate-limit.js";
import { parseBasicAuthorization } from "../../utils/security.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import { recordQualityGateAlert } from "../alerts/events.js";
import { authenticateIngestionKey, recordProjectKeyUsage } from "../ingestion/services.js";
import { type CheckEvaluationRunsOverrides, checkEvaluationRuns } from "./check.js";

export type PublicQualityGatesRouterOverrides = {
  authenticateIngestionKey?: typeof authenticateIngestionKey;
  recordProjectKeyUsage?: typeof recordProjectKeyUsage;
  recordQualityGateAlert?: typeof recordQualityGateAlert;
  check?: CheckEvaluationRunsOverrides;
};

export const createPublicQualityGatesRouter = (
  deps: ApiDependencies,
  overrides?: PublicQualityGatesRouterOverrides,
) => {
  const authenticateKey = overrides?.authenticateIngestionKey ?? authenticateIngestionKey;
  const recordUsage = overrides?.recordProjectKeyUsage ?? recordProjectKeyUsage;
  const recordAlert = overrides?.recordQualityGateAlert ?? recordQualityGateAlert;
  return new Hono<AppEnv>().post(
    "/:gateId/evaluate",
    jsonInput(qualityGateCheckInputSchema, "invalid_check", "Invalid quality gate check"),
    async (c) => {
      const credentials = parseBasicAuthorization(c.req.header("authorization"));

      if (credentials === undefined) {
        c.header("WWW-Authenticate", 'Basic realm="Lens quality gates"');
        return apiError(c, 401, "unauthorized", "Lens public and secret keys are required");
      }

      const key = await authenticateKey(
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

      const input = c.req.valid("json");
      const checked = await checkEvaluationRuns(
        deps.clickhouse,
        deps.postgres.db,
        key.project.id,
        input,
        c.req.param("gateId"),
        { includeCases: false, signal: c.req.raw.signal },
        overrides?.check,
      );

      if (!checked.ok) {
        return apiError(c, checked.error.status, checked.error.code, checked.error.message);
      }

      const evaluation = checked.comparison.gate;

      if (evaluation === null) throw new Error("Quality gate check did not produce a verdict");

      const response = {
        ...evaluation,
        candidateRunId: input.candidateRunId,
        baselineRunId: input.baselineRunId,
      };
      await recordAlert(deps.postgres, deps.queues, deps.logger, key.project.id, response).catch(
        (error: unknown) =>
          deps.logger.warn(
            { err: error, projectId: key.project.id },
            "failed to record gate alert",
          ),
      );
      recordUsage(deps, key.apiKeyId, key.project.id);
      return c.json(response);
    },
  );
};
