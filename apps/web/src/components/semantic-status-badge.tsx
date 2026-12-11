import { Badge } from "@lens/ui/components/badge";
import type { ReactNode } from "react";

export type SemanticStatusTone = "success" | "error" | "warning" | "neutral";

const toneClassNames: Record<SemanticStatusTone, string> = {
  success: "border-0 bg-status-success-soft text-status-success",
  error: "border-0 bg-status-error-soft text-status-error",
  warning: "border-0 bg-status-warning-soft text-status-warning",
  neutral: "border-0 bg-muted text-muted-foreground",
};

export function SemanticStatusBadge(props: { tone: SemanticStatusTone; children: ReactNode }) {
  const className = toneClassNames[props.tone];

  return (
    <Badge variant="default" className={className}>
      {props.children}
    </Badge>
  );
}
