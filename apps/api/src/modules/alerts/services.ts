import type {
  AlertChannelInput,
  AlertIncident,
  AlertRuleInput,
  AlertRuleKind,
} from "@lens/contracts";
import {
  acknowledgeAlertIncident,
  activeAlertCounts,
  alertChannelCount,
  alertRuleCount,
  alertRuleSnapshot,
  createAlertChannel,
  createAlertRule,
  deleteAlertChannel,
  deleteAlertRule,
  getAlertChannelWithConfig,
  getAlertIncident,
  getAlertRule,
  getQualityGate,
  listAlertChannels,
  listAlertIncidents,
  listAlertRules,
  listIncidentDeliveries,
  listTracesByIds,
  queryAlertContributorAnalysis,
  queryAlertSignalSeries,
  resolveAlertContributorRange,
  resolveAlertIncident,
  updateAlertChannel,
  updateAlertRule,
} from "@lens/db";
import type { ApiDependencies } from "../../utils/types.js";

export type AlertServiceOverrides = {
  alertChannelCount?: typeof alertChannelCount;
  createAlertChannel?: typeof createAlertChannel;
  deleteAlertChannel?: typeof deleteAlertChannel;
  getAlertChannelWithConfig?: typeof getAlertChannelWithConfig;
  listAlertChannels?: typeof listAlertChannels;
  updateAlertChannel?: typeof updateAlertChannel;
};

export function fetchAlertRules(deps: ApiDependencies, projectId: string) {
  return listAlertRules(deps.postgres.db, projectId);
}

export function countAlertRules(deps: ApiDependencies, projectId: string) {
  return alertRuleCount(deps.postgres.db, projectId);
}

export function addAlertRule(
  deps: ApiDependencies,
  projectId: string,
  userId: string,
  input: AlertRuleInput,
) {
  return createAlertRule(deps.postgres.db, projectId, userId, input);
}

export function editAlertRule(
  deps: ApiDependencies,
  projectId: string,
  ruleId: string,
  input: AlertRuleInput,
) {
  return updateAlertRule(deps.postgres.db, projectId, ruleId, input);
}

export function removeAlertRule(deps: ApiDependencies, projectId: string, ruleId: string) {
  return deleteAlertRule(deps.postgres.db, projectId, ruleId);
}

export function fetchAlertChannels(
  deps: ApiDependencies,
  projectId: string,
  overrides?: AlertServiceOverrides,
) {
  return (overrides?.listAlertChannels ?? listAlertChannels)(deps.postgres.db, projectId);
}

export function countAlertChannels(
  deps: ApiDependencies,
  projectId: string,
  overrides?: AlertServiceOverrides,
) {
  return (overrides?.alertChannelCount ?? alertChannelCount)(deps.postgres.db, projectId);
}

export function addAlertChannel(
  deps: ApiDependencies,
  projectId: string,
  userId: string,
  input: AlertChannelInput,
  overrides?: AlertServiceOverrides,
) {
  return (overrides?.createAlertChannel ?? createAlertChannel)(
    deps.postgres.db,
    projectId,
    userId,
    input,
  );
}

export function editAlertChannel(
  deps: ApiDependencies,
  projectId: string,
  channelId: string,
  input: AlertChannelInput,
  overrides?: AlertServiceOverrides,
) {
  return (overrides?.updateAlertChannel ?? updateAlertChannel)(
    deps.postgres.db,
    projectId,
    channelId,
    input,
  );
}

export function removeAlertChannel(
  deps: ApiDependencies,
  projectId: string,
  channelId: string,
  overrides?: AlertServiceOverrides,
) {
  return (overrides?.deleteAlertChannel ?? deleteAlertChannel)(
    deps.postgres.db,
    projectId,
    channelId,
  );
}

export function fetchAlertChannelWithConfig(
  deps: ApiDependencies,
  projectId: string,
  channelId: string,
  overrides?: AlertServiceOverrides,
) {
  return (overrides?.getAlertChannelWithConfig ?? getAlertChannelWithConfig)(
    deps.postgres.db,
    projectId,
    channelId,
  );
}

export function countActiveAlerts(deps: ApiDependencies, projectId: string) {
  return activeAlertCounts(deps.postgres.db, projectId);
}

export function fetchAlertIncidents(
  deps: ApiDependencies,
  projectId: string,
  query: {
    status: "active" | "resolved" | undefined;
    kind: AlertRuleKind | undefined;
    page: number;
    pageSize: number;
  },
) {
  return listAlertIncidents(deps.postgres.db, projectId, query);
}

export function markAlertIncidentAcknowledged(
  deps: ApiDependencies,
  projectId: string,
  incidentId: string,
  userId: string,
) {
  return acknowledgeAlertIncident(deps.postgres.db, projectId, incidentId, userId);
}

export function markAlertIncidentResolved(
  deps: ApiDependencies,
  projectId: string,
  incidentId: string,
  userId: string,
) {
  return resolveAlertIncident(deps.postgres.db, projectId, incidentId, userId);
}

export async function alertGateExists(
  deps: ApiDependencies,
  projectId: string,
  input: { kind: string; qualityGateId?: string },
) {
  if (input.kind !== "failed_quality_gate") return true;

  return Boolean(
    input.qualityGateId && (await getQualityGate(deps.postgres.db, projectId, input.qualityGateId)),
  );
}

export async function loadAlertIncidentDetail(
  deps: ApiDependencies,
  projectId: string,
  incidentId: string,
) {
  const stored = await getAlertIncident(deps.postgres.db, projectId, incidentId);

  if (!stored) return undefined;

  const currentRule =
    !stored.rule && stored.incident.ruleId
      ? await getAlertRule(deps.postgres.db, projectId, stored.incident.ruleId)
      : undefined;
  const rule = stored.rule ?? (currentRule ? alertRuleSnapshot(currentRule) : null);
  const [traces, signal, contributorAnalysis, deliveries] = await Promise.all([
    listTracesByIds(deps.clickhouse, projectId, stored.incident.evidence.traceIds ?? []),
    rule ? queryAlertSignalSeries(deps.clickhouse, projectId, rule, stored.incident) : null,
    rule ? incidentContributorAnalysis(deps, projectId, rule, stored.incident) : null,
    listIncidentDeliveries(deps.postgres.db, projectId, incidentId),
  ]);
  const tracesById = new Map(traces.map((trace) => [trace.traceId, trace]));
  return {
    incident: stored.incident,
    rule,
    signal,
    contributorAnalysis,
    evidenceTraces: (stored.incident.evidence.traceIds ?? []).map((traceId) => ({
      traceId,
      trace: tracesById.get(traceId) ?? null,
    })),
    deliveries,
  };
}

async function incidentContributorAnalysis(
  deps: ApiDependencies,
  projectId: string,
  rule: AlertRuleInput,
  incident: AlertIncident,
) {
  if (!("windowMinutes" in rule)) return null;

  try {
    return await queryAlertContributorAnalysis(deps.clickhouse, projectId, rule, incident);
  } catch (error) {
    deps.logger.warn(
      { err: error, projectId, incidentId: incident.id },
      "failed to analyze alert contributors",
    );
    return {
      ...resolveAlertContributorRange(rule.windowMinutes, incident),
      hints: [],
      unavailableReason: "analysis_failed" as const,
    };
  }
}
