import { qualityGateCheckInputSchema } from "@lens/contracts";
import { Hono } from "hono";
import { projectKey } from "../../middleware/access.js";
import { apiError, jsonInput } from "../../middleware/http.js";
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
    projectKey(deps, "Lens quality gates", authenticateKey),
    jsonInput(qualityGateCheckInputSchema, "invalid_check", "Invalid quality gate check"),
    async (c) => {
      const key = c.get("projectKey");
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
      await recordAlert(deps.postgres, key.project.id, response).catch((error: unknown) =>
        deps.logger.warn({ err: error, projectId: key.project.id }, "failed to record gate alert"),
      );
      recordUsage(deps, key.apiKeyId, key.project.id);
      return c.json(response);
    },
  );
};
