import {
  type AlertRuleKind,
  type EvaluateAlertsJob,
  evaluateAlertsJobSchema,
} from "@lens/contracts";
import {
  autoResolveAlertIncident,
  listEnabledAlertRules,
  queryAlertMeasurement,
  raiseAlertIncident,
  updateAlertRuleState,
} from "@lens/db";
import type { Job } from "bullmq";
import type { ProcessorDependencies } from "./processors.js";

const thresholdKinds: AlertRuleKind[] = [
  "trace_error_rate",
  "trace_p95_latency_ms",
  "tool_error_rate",
];
const minEvaluationIntervalMs = 45_000;

export type AlertStore = {
  autoResolveAlertIncident: typeof autoResolveAlertIncident;
  listEnabledAlertRules: typeof listEnabledAlertRules;
  queryAlertMeasurement: typeof queryAlertMeasurement;
  raiseAlertIncident: typeof raiseAlertIncident;
  updateAlertRuleState: typeof updateAlertRuleState;
};

const defaultAlertStore: AlertStore = {
  autoResolveAlertIncident,
  listEnabledAlertRules,
  queryAlertMeasurement,
  raiseAlertIncident,
  updateAlertRuleState,
};

export type AlertProcessorDependencies = ProcessorDependencies & {
  alertStore?: Partial<AlertStore>;
};

export function createAlertProcessor(deps: AlertProcessorDependencies) {
  const store = { ...defaultAlertStore, ...deps.alertStore };
  return async (job: Job<EvaluateAlertsJob>) => {
    const data = evaluateAlertsJobSchema.parse(job.data);
    const now = new Date();
    const rules = (await store.listEnabledAlertRules(deps.postgres.db, data.projectId)).filter(
      (rule) => thresholdKinds.includes(rule.kind),
    );

    for (const rule of rules) {
      if (!("minimumSamples" in rule)) continue;

      if (
        rule.lastEvaluatedAt !== null &&
        rule.lastEvaluatedAt !== undefined &&
        now.getTime() - Date.parse(rule.lastEvaluatedAt) < minEvaluationIntervalMs
      ) {
        continue;
      }

      try {
        const measurement = await store.queryAlertMeasurement(deps.clickhouse, rule, now);

        if (measurement === undefined || measurement.sampleCount < rule.minimumSamples) {
          await store.updateAlertRuleState(deps.postgres.db, rule.id, {
            consecutiveBreaches: 0,
            lastEvaluatedAt: now,
          });
          continue;
        }

        if (measurement.value < rule.threshold) {
          const resolved = await store.autoResolveAlertIncident(
            deps.postgres.db,
            rule.id,
            "threshold",
            "healthy",
            now,
          );
          const nextState: Parameters<typeof updateAlertRuleState>[2] = {
            consecutiveBreaches: 0,
            lastEvaluatedAt: now,
          };

          if (resolved) {
            nextState.cooldownUntil = new Date(now.getTime() + 30 * 60_000);
          }

          await store.updateAlertRuleState(deps.postgres.db, rule.id, nextState);
          continue;
        }

        const consecutiveBreaches = rule.consecutiveBreaches + 1;
        await store.updateAlertRuleState(deps.postgres.db, rule.id, {
          consecutiveBreaches,
          lastEvaluatedAt: now,
        });

        if (
          consecutiveBreaches >= 2 &&
          (rule.cooldownUntil === null || Date.parse(rule.cooldownUntil) <= now.getTime())
        ) {
          await store.raiseAlertIncident(
            deps.postgres.db,
            rule,
            {
              subjectKey: "threshold",
              summary: alertSummary(rule.kind, measurement.value, rule.threshold),
              observedValue: measurement.value,
              sampleCount: measurement.sampleCount,
              evidence: measurement.evidence,
            },
            now,
          );
        }
      } catch (error) {
        deps.logger.error(
          { err: error, ruleId: rule.id, projectId: rule.projectId },
          "failed to evaluate alert rule",
        );
      }
    }
  };
}

function alertSummary(kind: AlertRuleKind, value: number, threshold: number): string {
  if (kind === "trace_p95_latency_ms") {
    return `P95 trace duration is ${Math.round(value)} ms (threshold ${Math.round(threshold)} ms)`;
  }

  const label = kind === "tool_error_rate" ? "Tool error rate" : "Trace error rate";
  return `${label} is ${(value * 100).toFixed(1)}% (threshold ${(threshold * 100).toFixed(1)}%)`;
}
