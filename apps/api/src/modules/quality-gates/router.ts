import { qualityGateInputSchema } from "@lens/contracts";
import { Hono } from "hono";
import { projectAdmin, projectMember } from "../../middleware/access.js";
import { apiError, conflictOrThrow, isUuidParam, jsonInput } from "../../middleware/http.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import {
  addQualityGate,
  editQualityGate,
  fetchQualityGate,
  fetchQualityGates,
  removeQualityGateWithDependentRules,
} from "./service.js";

export const createQualityGatesRouter = (deps: ApiDependencies) =>
  new Hono<AppEnv>()
    .get("/:projectId/quality-gates", projectMember(deps), async (c) => {
      const access = c.get("access");

      return c.json({ items: await fetchQualityGates(deps, access.project.id) });
    })
    .post(
      "/:projectId/quality-gates",
      projectAdmin(deps),
      jsonInput(qualityGateInputSchema, "invalid_gate", "Invalid quality gate"),
      async (c) => {
        const access = c.get("access");

        const parsed = c.req.valid("json");
        try {
          return c.json(await addQualityGate(deps, access.project.id, parsed), 201);
        } catch (error) {
          return conflictOrThrow(
            c,
            error,
            "duplicate_gate",
            "A gate with this name already exists",
          );
        }
      },
    )
    .patch(
      "/:projectId/quality-gates/:gateId",
      projectAdmin(deps),
      jsonInput(qualityGateInputSchema, "invalid_gate", "Invalid quality gate"),
      async (c) => {
        const access = c.get("access");

        const parsed = c.req.valid("json");
        const gateId = c.req.param("gateId");

        if (!isUuidParam(gateId)) return apiError(c, 404, "not_found", "Quality gate not found");

        const gate = await fetchQualityGate(deps, access.project.id, gateId);

        if (gate === undefined) return apiError(c, 404, "not_found", "Quality gate not found");

        try {
          return c.json(await editQualityGate(deps, access.project.id, gateId, parsed));
        } catch (error) {
          return conflictOrThrow(
            c,
            error,
            "duplicate_gate",
            "A gate with this name already exists",
          );
        }
      },
    )
    .delete("/:projectId/quality-gates/:gateId", projectAdmin(deps), async (c) => {
      const access = c.get("access");

      const gateId = c.req.param("gateId");

      if (!isUuidParam(gateId)) return apiError(c, 404, "not_found", "Quality gate not found");

      const deleted = await removeQualityGateWithDependentRules(deps, access.project.id, gateId);
      return deleted ? c.body(null, 204) : apiError(c, 404, "not_found", "Quality gate not found");
    });
