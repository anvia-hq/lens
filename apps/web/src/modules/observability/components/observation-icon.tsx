import type { SpanDetail } from "@lens/contracts";
import {
  Activity,
  Check,
  LayersThree as Layers3,
  Search,
  Sparkles,
  Users,
  Zap,
} from "@mynaui/icons-react";

function observationIconForKind(kind: SpanDetail["observationKind"]) {
  switch (kind) {
    case "generation":
    case "embedding":
      return Sparkles;
    case "tool":
      return Zap;
    case "agent":
    case "chain":
      return Users;
    case "retriever":
      return Search;
    case "evaluator":
    case "guardrail":
      return Check;
    case "event":
      return Activity;
    default:
      return Layers3;
  }
}

export function ObservationIcon({ kind }: { kind: SpanDetail["observationKind"] }) {
  const Icon = observationIconForKind(kind);
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
      <Icon className="size-4" />
    </span>
  );
}
