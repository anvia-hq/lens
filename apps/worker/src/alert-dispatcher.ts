import { type DispatchAlertJob, dispatchAlertJobSchema } from "@lens/contracts";
import { loadDeliveryForDispatch, markDeliveryAttempt, markDeliveryFinished } from "@lens/db";
import { AlertDeliveryError, deliverAlert, renderAlertMessage } from "@lens/notifications";
import { type Job, UnrecoverableError } from "bullmq";
import type { ProcessorDependencies } from "./processors.js";

export type AlertDispatchOps = {
  loadDeliveryForDispatch: typeof loadDeliveryForDispatch;
  markDeliveryAttempt: typeof markDeliveryAttempt;
  markDeliveryFinished: typeof markDeliveryFinished;
  deliverAlert: typeof deliverAlert;
};

const defaultAlertDispatchOps: AlertDispatchOps = {
  loadDeliveryForDispatch,
  markDeliveryAttempt,
  markDeliveryFinished,
  deliverAlert,
};

export type AlertDispatchDependencies = ProcessorDependencies & {
  dispatchOps?: Partial<AlertDispatchOps>;
};

export function createAlertDispatchProcessor(deps: AlertDispatchDependencies) {
  const ops = { ...defaultAlertDispatchOps, ...deps.dispatchOps };
  return async (job: Job<DispatchAlertJob>) => {
    const { deliveryId } = dispatchAlertJobSchema.parse(job.data);
    const payload = await ops.loadDeliveryForDispatch(deps.postgres.db, deliveryId);

    if (payload?.delivery.status !== "pending") return;

    const { delivery, channel, incident, projectName } = payload;

    if (!channel) {
      await ops.markDeliveryFinished(
        deps.postgres.db,
        deliveryId,
        "failed",
        delivery.attempts + 1,
        "channel deleted",
      );
      return;
    }

    const message = renderAlertMessage({
      ruleName: incident.ruleName,
      kind: incident.kind,
      summary: incident.summary,
      projectName,
      observedValue: incident.observedValue,
      threshold: incident.threshold,
      incidentUrl: new URL(`/${incident.projectId}/alerts/${incident.id}`, deps.appUrl).toString(),
    });
    try {
      await ops.deliverAlert(channel, message, {
        event: "alert.opened",
        projectId: incident.projectId,
        incident,
      });
    } catch (error) {
      const attempts = job.attemptsMade + 1;
      const maxAttempts = job.opts.attempts ?? 1;
      const retryable = !(error instanceof AlertDeliveryError) || error.retryable;
      const detail = error instanceof Error ? error.message : String(error);

      if (retryable && attempts < maxAttempts) {
        await ops.markDeliveryAttempt(deps.postgres.db, deliveryId, attempts, detail);
        throw error;
      }

      await ops.markDeliveryFinished(deps.postgres.db, deliveryId, "failed", attempts, detail);
      throw new UnrecoverableError(detail);
    }
    await ops.markDeliveryFinished(
      deps.postgres.db,
      deliveryId,
      "delivered",
      job.attemptsMade + 1,
      null,
    );
  };
}
