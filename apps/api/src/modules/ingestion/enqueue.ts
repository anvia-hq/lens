import type { QueueJobMap } from "@lens/contracts";
import type { LensQueues } from "@lens/queue";

type IngestQueueKey = "evaluations" | "ingest";

function isJobNotInFailedStateError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  if ((error as { code?: unknown }).code === -3) {
    return true;
  }

  const message = (error as { message?: unknown }).message;
  return typeof message === "string" && message.includes("is not in the failed state");
}

export async function enqueueIngestJob<Key extends IngestQueueKey>(
  queue: LensQueues[Key],
  name: keyof QueueJobMap[Key] & string,
  data: QueueJobMap[Key][keyof QueueJobMap[Key] & string],
  jobId: string,
): Promise<void> {
  const existing = await queue.getJob(jobId);

  if (existing !== undefined) {
    if (await existing.isFailed()) {
      try {
        await existing.retry("failed", { resetAttemptsMade: true });
      } catch (error) {
        if (!isJobNotInFailedStateError(error)) {
          throw error;
        }

        const current = await queue.getJob(jobId);

        if (current !== undefined && (await current.isFailed())) {
          throw error;
        }
      }
    }

    return;
  }

  const rawAdd: unknown = queue.add;
  const add = rawAdd as (
    name: string,
    data: unknown,
    options: { jobId: string },
  ) => Promise<unknown>;
  await add(name, data, { jobId });
}
