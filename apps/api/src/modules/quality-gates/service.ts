import type { QualityGateInput } from "@lens/contracts";
import {
  createQualityGate,
  deleteAlertRule,
  deleteQualityGate,
  getQualityGate,
  listAlertRules,
  listQualityGates,
  updateQualityGate,
} from "@lens/db";
import type { ApiDependencies } from "../../utils/types.js";

export function fetchQualityGates(deps: ApiDependencies, projectId: string) {
  return listQualityGates(deps.postgres.db, projectId);
}

export function addQualityGate(deps: ApiDependencies, projectId: string, input: QualityGateInput) {
  return createQualityGate(deps.postgres.db, projectId, input);
}

export function fetchQualityGate(deps: ApiDependencies, projectId: string, gateId: string) {
  return getQualityGate(deps.postgres.db, projectId, gateId);
}

export function editQualityGate(
  deps: ApiDependencies,
  projectId: string,
  gateId: string,
  input: QualityGateInput,
) {
  return updateQualityGate(deps.postgres.db, projectId, gateId, input);
}

export function removeQualityGateWithDependentRules(
  deps: ApiDependencies,
  projectId: string,
  gateId: string,
) {
  return deps.postgres.db.transaction(async (tx) => {
    const dependentRules = (await listAlertRules(tx, projectId)).filter(
      (rule) => rule.kind === "failed_quality_gate" && rule.qualityGateId === gateId,
    );
    for (const rule of dependentRules) {
      await deleteAlertRule(tx, projectId, rule.id);
    }
    return deleteQualityGate(tx, projectId, gateId);
  });
}
