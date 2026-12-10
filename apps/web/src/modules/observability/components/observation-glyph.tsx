import type { ObservationKind, TraceStatus } from "@lens/contracts";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { cn } from "@lens/ui/lib/utils";
import { observationIcon } from "../utils/observation-icon";

/** What each glyph colour and icon means; the glyph is the densest encoding in the product. */
const observationDescriptions: Record<ObservationKind, string> = {
  generation: "Model generation — one LLM call with tokens, cost, and model",
  embedding: "Embedding — vector request against an embedding model",
  tool: "Tool call — a function or external service your agent invoked",
  agent: "Agent — an autonomous unit that owns child spans",
  chain: "Chain — a grouped sequence of steps",
  retriever: "Retriever — documents fetched from a store before generation",
  evaluator: "Evaluator — a scored check attached to this trace",
  guardrail: "Guardrail — a policy check that can fail the run",
  event: "Event — a point in time recorded inside the trace",
  span: "Span — a generic timed unit of work",
};

export function observationHint(kind: ObservationKind): string {
  return observationDescriptions[kind] ?? observationDescriptions.span;
}

export function ObservationGlyph(props: {
  kind: ObservationKind;
  status?: TraceStatus;
  size?: "small" | "medium" | "large";
}) {
  const Icon = observationIcon(props.kind);
  const tone =
    props.status === "error" && props.kind !== "tool"
      ? "bg-status-error text-destructive-foreground"
      : observationTone(props.kind);
  return (
    <WithTooltip
      delay={500}
      description={observationHint(props.kind)}
      label={kindLabel(props.kind)}
      side="top"
    >
      <span
        aria-label={`${kindLabel(props.kind)}${props.status === "error" && props.kind !== "tool" ? ", failed" : ""}`}
        className={cn(
          "relative z-10 grid size-4 shrink-0 place-items-center rounded-sm [&_svg]:size-2.5",
          tone,
          props.size === "medium" && "size-6 rounded-md [&_svg]:size-3.5",
          props.size === "large" && "size-9 rounded-lg [&_svg]:size-4",
        )}
        role="img"
      >
        <Icon />
      </span>
    </WithTooltip>
  );
}

function kindLabel(kind: ObservationKind): string {
  if (kind === "generation") return "Generation";
  if (kind === "embedding") return "Embedding";
  if (kind === "tool") return "Tool";
  if (kind === "agent") return "Agent";
  if (kind === "chain") return "Chain";
  if (kind === "retriever") return "Retriever";
  if (kind === "evaluator") return "Evaluator";
  if (kind === "guardrail") return "Guardrail";
  if (kind === "event") return "Event";
  return "Span";
}

function observationTone(kind: ObservationKind): string {
  if (kind === "generation" || kind === "embedding")
    return "bg-observation-generation text-observation-foreground";
  if (kind === "tool") return "bg-observation-tool text-observation-foreground";
  if (kind === "agent" || kind === "chain")
    return "bg-observation-agent text-observation-foreground";
  return "bg-foreground text-background";
}
