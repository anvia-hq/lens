import type { SessionSummary } from "@lens/contracts";
import { StatusBadge } from "./status-badge";

function sessionBadgeStatus(status: SessionSummary["status"]) {
  if (status === "error") return "error";

  if (status === "running") return "running";

  return "ok";
}

export function SessionStatusBadge({ summary }: { summary: Pick<SessionSummary, "status"> }) {
  return <StatusBadge status={sessionBadgeStatus(summary.status)} />;
}
