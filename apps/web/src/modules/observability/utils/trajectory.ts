import type { SessionTurnPayload, TraceSpanSummary, TraceSummary } from "@lens/contracts";
import { extractSessionMessageText } from "./session";
import { buildSpanForest, flattenSpanForest, spanDurationMs } from "./trace-detail";

export type TrajectoryMessage = {
  text: string;
  spanId: string;
  spanName: string;
};

export type TrajectoryStep = {
  span: TraceSpanSummary;
  depth: number;
  durationMs: number;
};

export type TrajectoryTurn = {
  trace: TraceSummary;
  userInput: TrajectoryMessage | null;
  assistantOutput: TrajectoryMessage | null;
  steps: TrajectoryStep[];
  allSpans: TraceSpanSummary[];
};

export function buildTrajectoryTurn(input: {
  trace: TraceSummary;
  spans: TraceSpanSummary[];
  prompt?: SessionTurnPayload | null;
  response?: SessionTurnPayload | null;
}): TrajectoryTurn {
  const forest = buildSpanForest(input.spans);
  const flat = flattenSpanForest(forest);
  const ordered = flat.map((row) => row.span);

  const rootWithInput = ordered.find(
    (span) => span.parentSpanId === null && hasPreview(span.inputPreview),
  );
  const firstWithInput = ordered.find((span) => hasPreview(span.inputPreview));
  const inputSource = rootWithInput ?? firstWithInput;

  const userInput = resolveUserInput(input.prompt, inputSource, input.trace, ordered);

  const rootWithOutput = [...ordered]
    .reverse()
    .find((span) => span.parentSpanId === null && hasPreview(span.outputPreview));
  const lastNonToolOutput = [...ordered]
    .reverse()
    .find(
      (span) =>
        hasPreview(span.outputPreview) &&
        span.observationKind !== "tool" &&
        span.observationKind !== "event",
    );
  const lastWithOutput = [...ordered].reverse().find((span) => hasPreview(span.outputPreview));
  const outputSource = rootWithOutput ?? lastNonToolOutput ?? lastWithOutput;

  const assistantOutput = resolveAssistantOutput(
    input.response,
    outputSource,
    input.trace,
    ordered,
  );

  const hasChildren = flat.some((row) => row.depth > 0);
  const steps: TrajectoryStep[] = [];
  for (const row of flat) {
    const include =
      !hasChildren ||
      row.depth > 0 ||
      row.span.status === "error" ||
      row.span.observationKind === "generation" ||
      row.span.observationKind === "tool";

    if (!include) continue;

    steps.push({
      span: row.span,
      depth: hasChildren ? Math.max(0, row.depth - 1) : 0,
      durationMs: spanDurationMs(row.span),
    });
  }

  return {
    trace: input.trace,
    userInput: userInput && userInput.text.trim().length > 0 ? userInput : null,
    assistantOutput:
      assistantOutput && assistantOutput.text.trim().length > 0 ? assistantOutput : null,
    steps,
    allSpans: ordered,
  };
}

export function filterTrajectorySteps(steps: TrajectoryStep[], query: string): TrajectoryStep[] {
  const normalized = query.trim().toLowerCase();

  if (normalized.length === 0) return steps;

  return steps.filter(({ span }) =>
    [
      span.name,
      span.observationKind,
      span.model,
      span.serviceName,
      span.spanId,
      span.inputPreview,
      span.outputPreview,
      span.statusMessage,
    ]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .some((value) => value.toLowerCase().includes(normalized)),
  );
}

function resolveUserInput(
  prompt: SessionTurnPayload | null | undefined,
  inputSource: TraceSpanSummary | undefined,
  trace: TraceSummary,
  ordered: TraceSpanSummary[],
): TrajectoryMessage | null {
  if (prompt) {
    return {
      text: extractSessionMessageText(prompt.value, "user"),
      spanId: prompt.spanId,
      spanName: prompt.spanName,
    };
  }

  if (inputSource?.inputPreview) {
    return {
      text: inputSource.inputPreview,
      spanId: inputSource.spanId,
      spanName: inputSource.name,
    };
  }

  if (trace.inputPreview) {
    return {
      text: trace.inputPreview,
      spanId: ordered[0]?.spanId ?? "",
      spanName: ordered[0]?.name ?? trace.name,
    };
  }

  return null;
}

function resolveAssistantOutput(
  response: SessionTurnPayload | null | undefined,
  outputSource: TraceSpanSummary | undefined,
  trace: TraceSummary,
  ordered: TraceSpanSummary[],
): TrajectoryMessage | null {
  if (response) {
    return {
      text: extractSessionMessageText(response.value, "assistant"),
      spanId: response.spanId,
      spanName: response.spanName,
    };
  }

  if (outputSource?.outputPreview) {
    return {
      text: outputSource.outputPreview,
      spanId: outputSource.spanId,
      spanName: outputSource.name,
    };
  }

  if (trace.outputPreview) {
    return {
      text: trace.outputPreview,
      spanId: ordered.at(-1)?.spanId ?? "",
      spanName: ordered.at(-1)?.name ?? trace.name,
    };
  }

  return null;
}

function hasPreview(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
