import { alertChannelInputSchema, alertRuleInputSchema, alertRuleKinds } from "@lens/contracts";
import { AlertDeliveryError, deliverAlert, renderAlertMessage } from "@lens/notifications";
import { Hono } from "hono";
import {
  apiError,
  conflictOrThrow,
  isUuidParam,
  jsonInput,
  requiredSession,
} from "../../middleware/http.js";
import { canManage, requireProjectAccess } from "../../utils/access.js";
import type { ApiDependencies, AppEnv } from "../../utils/types.js";
import {
  type AlertServiceOverrides,
  addAlertChannel,
  addAlertRule,
  alertGateExists,
  countActiveAlerts,
  countAlertChannels,
  countAlertRules,
  editAlertChannel,
  editAlertRule,
  fetchAlertChannels,
  fetchAlertChannelWithConfig,
  fetchAlertIncidents,
  fetchAlertRules,
  loadAlertIncidentDetail,
  markAlertIncidentAcknowledged,
  markAlertIncidentResolved,
  removeAlertChannel,
  removeAlertRule,
} from "./services.js";

export type AlertsRouterOverrides = {
  requireProjectAccess?: typeof requireProjectAccess;
  deliverAlert?: typeof deliverAlert;
  channels?: AlertServiceOverrides;
};

export const createAlertsRouter = (deps: ApiDependencies, overrides?: AlertsRouterOverrides) => {
  const checkAccess = overrides?.requireProjectAccess ?? requireProjectAccess;
  const sendAlert = overrides?.deliverAlert ?? deliverAlert;
  const channelOverrides = overrides?.channels;
  return new Hono<AppEnv>()
    .get("/:projectId/alert-rules", async (c) => {
      const access = await accessFor(c, deps, checkAccess);

      if (!access) return apiError(c, 404, "not_found", "Project not found");

      return c.json({ items: await fetchAlertRules(deps, access.project.id) });
    })
    .post(
      "/:projectId/alert-rules",
      jsonInput(alertRuleInputSchema, "invalid_rule", "Invalid alert rule"),
      async (c) => {
        const access = await accessFor(c, deps, checkAccess);

        if (!access) return apiError(c, 404, "not_found", "Project not found");

        if (!canManage(access.role)) return adminRequired(c);

        const parsed = c.req.valid("json");

        if ((await countAlertRules(deps, access.project.id)) >= 25) {
          return apiError(c, 409, "rule_limit", "A project can have up to 25 alert rules");
        }

        if (!(await alertGateExists(deps, access.project.id, parsed))) {
          return apiError(c, 400, "invalid_gate", "Quality gate not found");
        }

        try {
          const rule = await addAlertRule(
            deps,
            access.project.id,
            requiredSession(c).user.id,
            parsed,
          );
          queueEvaluation(deps, access.project.id);
          return c.json(rule, 201);
        } catch (error) {
          return conflictOrThrow(
            c,
            error,
            "duplicate_rule",
            "An alert rule with this name already exists",
          );
        }
      },
    )
    .patch(
      "/:projectId/alert-rules/:ruleId",
      jsonInput(alertRuleInputSchema, "invalid_rule", "Invalid alert rule"),
      async (c) => {
        const access = await accessFor(c, deps, checkAccess);

        if (!access) return apiError(c, 404, "not_found", "Project not found");

        if (!canManage(access.role)) return adminRequired(c);

        const ruleId = c.req.param("ruleId");

        if (!isUuidParam(ruleId)) return apiError(c, 404, "not_found", "Alert rule not found");

        const parsed = c.req.valid("json");

        if (!(await alertGateExists(deps, access.project.id, parsed))) {
          return apiError(c, 400, "invalid_gate", "Quality gate not found");
        }

        try {
          const rule = await editAlertRule(deps, access.project.id, ruleId, parsed);

          if (!rule) return apiError(c, 404, "not_found", "Alert rule not found");

          queueEvaluation(deps, access.project.id);
          return c.json(rule);
        } catch (error) {
          return conflictOrThrow(
            c,
            error,
            "duplicate_rule",
            "An alert rule with this name already exists",
          );
        }
      },
    )
    .delete("/:projectId/alert-rules/:ruleId", async (c) => {
      const access = await accessFor(c, deps, checkAccess);

      if (!access) return apiError(c, 404, "not_found", "Project not found");

      if (!canManage(access.role)) return adminRequired(c);

      const ruleId = c.req.param("ruleId");

      if (!isUuidParam(ruleId)) return apiError(c, 404, "not_found", "Alert rule not found");

      const deleted = await removeAlertRule(deps, access.project.id, ruleId);
      return deleted ? c.body(null, 204) : apiError(c, 404, "not_found", "Alert rule not found");
    })
    .get("/:projectId/alert-channels", async (c) => {
      const access = await accessFor(c, deps, checkAccess);

      if (!access) return apiError(c, 404, "not_found", "Project not found");

      return c.json({ items: await fetchAlertChannels(deps, access.project.id, channelOverrides) });
    })
    .post(
      "/:projectId/alert-channels",
      jsonInput(alertChannelInputSchema, "invalid_channel", "Invalid alert channel"),
      async (c) => {
        const access = await accessFor(c, deps, checkAccess);

        if (!access) return apiError(c, 404, "not_found", "Project not found");

        if (!canManage(access.role)) return adminRequired(c);

        const parsed = c.req.valid("json");

        if ((await countAlertChannels(deps, access.project.id, channelOverrides)) >= 25) {
          return apiError(c, 409, "channel_limit", "A project can have up to 25 alert channels");
        }

        try {
          const channel = await addAlertChannel(
            deps,
            access.project.id,
            requiredSession(c).user.id,
            parsed,
            channelOverrides,
          );
          return c.json(channel, 201);
        } catch (error) {
          return conflictOrThrow(
            c,
            error,
            "duplicate_rule",
            "An alert channel with this name already exists",
          );
        }
      },
    )
    .patch(
      "/:projectId/alert-channels/:channelId",
      jsonInput(alertChannelInputSchema, "invalid_channel", "Invalid alert channel"),
      async (c) => {
        const access = await accessFor(c, deps, checkAccess);

        if (!access) return apiError(c, 404, "not_found", "Project not found");

        if (!canManage(access.role)) return adminRequired(c);

        const channelId = c.req.param("channelId");

        if (!isUuidParam(channelId)) {
          return apiError(c, 404, "not_found", "Alert channel not found");
        }

        const parsed = c.req.valid("json");
        try {
          const channel = await editAlertChannel(
            deps,
            access.project.id,
            channelId,
            parsed,
            channelOverrides,
          );

          if (!channel) return apiError(c, 404, "not_found", "Alert channel not found");

          return c.json(channel);
        } catch (error) {
          return conflictOrThrow(
            c,
            error,
            "duplicate_rule",
            "An alert channel with this name already exists",
          );
        }
      },
    )
    .delete("/:projectId/alert-channels/:channelId", async (c) => {
      const access = await accessFor(c, deps, checkAccess);

      if (!access) return apiError(c, 404, "not_found", "Project not found");

      if (!canManage(access.role)) return adminRequired(c);

      const channelId = c.req.param("channelId");

      if (!isUuidParam(channelId)) {
        return apiError(c, 404, "not_found", "Alert channel not found");
      }

      const deleted = await removeAlertChannel(
        deps,
        access.project.id,
        channelId,
        channelOverrides,
      );
      return deleted ? c.body(null, 204) : apiError(c, 404, "not_found", "Alert channel not found");
    })
    .post("/:projectId/alert-channels/:channelId/test", async (c) => {
      const access = await accessFor(c, deps, checkAccess);

      if (!access) return apiError(c, 404, "not_found", "Project not found");

      if (!canManage(access.role)) return adminRequired(c);

      const channelId = c.req.param("channelId");

      if (!isUuidParam(channelId)) {
        return apiError(c, 404, "not_found", "Alert channel not found");
      }

      const channel = await fetchAlertChannelWithConfig(
        deps,
        access.project.id,
        channelId,
        channelOverrides,
      );

      if (!channel) return apiError(c, 404, "not_found", "Alert channel not found");

      const message = renderAlertMessage({
        ruleName: "Test alert",
        kind: "trace_error_rate",
        summary: "This is a test alert from Anvia Lens",
        projectName: access.project.name,
        observedValue: null,
        threshold: null,
        incidentUrl: new URL(`/${access.project.id}/alerts`, deps.config.PUBLIC_APP_URL).toString(),
      });
      try {
        await sendAlert(channel, message, { event: "alert.test", projectId: access.project.id });
        return c.json({ ok: true });
      } catch (error) {
        if (!(error instanceof AlertDeliveryError)) {
          deps.logger.warn({ err: error, channelId }, "unexpected alert channel test failure");
        }

        return apiError(
          c,
          502,
          "delivery_failed",
          error instanceof AlertDeliveryError ? error.message : "Delivery failed",
        );
      }
    })
    .get("/:projectId/alerts/active-count", async (c) => {
      const access = await accessFor(c, deps, checkAccess);

      if (!access) return apiError(c, 404, "not_found", "Project not found");

      return c.json(await countActiveAlerts(deps, access.project.id));
    })
    .get("/:projectId/alerts", async (c) => {
      const access = await accessFor(c, deps, checkAccess);

      if (!access) return apiError(c, 404, "not_found", "Project not found");

      const status = c.req.query("status");
      const kind = c.req.query("kind");
      const page = positiveInteger(c.req.query("page"), 1);
      const pageSize = positiveInteger(c.req.query("pageSize"), 50);

      if (status && status !== "active" && status !== "resolved") {
        return apiError(c, 400, "invalid_query", "Invalid alert status");
      }

      if (kind && !alertRuleKinds.includes(kind as (typeof alertRuleKinds)[number])) {
        return apiError(c, 400, "invalid_query", "Invalid alert kind");
      }

      return c.json(
        await fetchAlertIncidents(deps, access.project.id, {
          status: status as "active" | "resolved" | undefined,
          kind: kind as (typeof alertRuleKinds)[number] | undefined,
          page,
          pageSize,
        }),
      );
    })
    .get("/:projectId/alerts/:incidentId", async (c) => {
      const access = await accessFor(c, deps, checkAccess);

      if (!access) return apiError(c, 404, "not_found", "Project not found");

      const incidentId = c.req.param("incidentId");

      if (!isUuidParam(incidentId)) {
        return apiError(c, 404, "not_found", "Alert incident not found");
      }

      const detail = await loadAlertIncidentDetail(deps, access.project.id, incidentId);
      return detail === undefined
        ? apiError(c, 404, "not_found", "Alert incident not found")
        : c.json(detail);
    })
    .post("/:projectId/alerts/:incidentId/acknowledge", async (c) => {
      const access = await accessFor(c, deps, checkAccess);

      if (!access) return apiError(c, 404, "not_found", "Project not found");

      const incidentId = c.req.param("incidentId");

      if (!isUuidParam(incidentId)) {
        return apiError(c, 404, "not_found", "Alert incident not found");
      }

      const incident = await markAlertIncidentAcknowledged(
        deps,
        access.project.id,
        incidentId,
        requiredSession(c).user.id,
      );
      return incident
        ? c.json(incident)
        : apiError(c, 409, "not_open", "Only open alerts can be acknowledged");
    })
    .post("/:projectId/alerts/:incidentId/resolve", async (c) => {
      const access = await accessFor(c, deps, checkAccess);

      if (!access) return apiError(c, 404, "not_found", "Project not found");

      const incidentId = c.req.param("incidentId");

      if (!isUuidParam(incidentId)) {
        return apiError(c, 404, "not_found", "Alert incident not found");
      }

      const incident = await markAlertIncidentResolved(
        deps,
        access.project.id,
        incidentId,
        requiredSession(c).user.id,
      );
      return incident
        ? c.json(incident)
        : apiError(c, 409, "not_active", "Only active alerts can be resolved");
    });
};

async function accessFor(
  c: Parameters<typeof requiredSession>[0],
  deps: ApiDependencies,
  checkAccess: typeof requireProjectAccess,
) {
  return checkAccess(deps.postgres.db, c.req.param("projectId") ?? "", requiredSession(c).user.id);
}

function queueEvaluation(deps: ApiDependencies, projectId: string) {
  void deps.queues.alerts
    .add("evaluate-alert-rules", { projectId })
    .catch((error: unknown) =>
      deps.logger.warn({ err: error, projectId }, "failed to queue alert evaluation"),
    );
}

function adminRequired(c: Parameters<typeof requiredSession>[0]) {
  return apiError(c, 403, "forbidden", "Admin access is required");
}

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
