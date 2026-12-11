import type { TraceStatus } from "@lens/contracts";
import { SemanticStatusBadge } from "../../../components/semantic-status-badge";

export {
  SemanticStatusBadge,
  type SemanticStatusTone,
} from "../../../components/semantic-status-badge";

function statusBadgeMeta(status: TraceStatus) {
  if (status === "running") return { label: "Running", tone: "warning" } as const;

  if (status === "ok") return { label: "Success", tone: "success" } as const;

  if (status === "error") return { label: "Error", tone: "error" } as const;

  return { label: "Unset", tone: "neutral" } as const;
}

export function StatusBadge({ status }: { status: TraceStatus }) {
  const { label, tone } = statusBadgeMeta(status);
  return <SemanticStatusBadge tone={tone}>{label}</SemanticStatusBadge>;
}
