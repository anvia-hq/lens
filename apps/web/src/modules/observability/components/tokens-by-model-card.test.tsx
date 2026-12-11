import type { ModelMetrics } from "@lens/contracts";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TokensByModelCard } from "./tokens-by-model-card";

afterEach(cleanup);

function model(name: string | null, totalTokens: number): ModelMetrics {
  return {
    model: name,
    generations: 10,
    errors: 0,
    errorRate: 0,
    inputTokens: Math.round(totalTokens * 0.75),
    outputTokens: Math.round(totalTokens * 0.25),
    totalTokens,
    tokenShare: 0.1,
    tokensPerGeneration: totalTokens / 10,
    durationP95Ms: 800,
  };
}

describe("TokensByModelCard", () => {
  it("caps displayed rows at 5 and clamps overflow bar widths to 100%", () => {
    const models = [
      model("gpt-4.1", 1000),
      model("gpt-4.1-mini", 1000),
      model("claude-sonnet-4", 1000),
      model("gemini-2.5-pro", 1000),
      model("gemini-2.5-flash", 1000),
      model("claude-haiku-4-5", 1000),
      model("llama-3.3", 1000),
      model("mistral-large", 1000),
    ];

    const { container } = render(<TokensByModelCard models={models} />);

    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByText("+4 other models")).toBeTruthy();

    const widthMatches = Array.from(
      container.querySelectorAll<HTMLElement>("[style*='width']"),
    ).flatMap((el) => {
      const value = Number.parseFloat(el.style.width);
      return Number.isFinite(value) ? [value] : [];
    });
    expect(widthMatches.every((value) => value >= 0 && value <= 100)).toBe(true);
  });

  it("renders empty state when total tokens are zero", () => {
    render(<TokensByModelCard models={[model("gpt-4.1", 0)]} />);
    expect(screen.getByText("No model token usage recorded in this window.")).toBeTruthy();
  });
});
