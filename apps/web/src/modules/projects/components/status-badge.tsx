import { Badge } from "@lens/ui/components/badge";

const statusVariants = {
  ok: "secondary",
  error: "destructive",
  unset: "outline",
} as const;

const statusLabels = {
  ok: "Success",
  error: "Error",
  unset: "Unset",
} as const;

export function StatusBadge({ status }: { status: "ok" | "error" | "unset" }) {
  return <Badge variant={statusVariants[status]}>{statusLabels[status]}</Badge>;
}
