import { TooltipProvider } from "@lens/ui/components/tooltip";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { formatFullTimestamp, formatTableTimestamp, TableTimestamp } from "./table-timestamp";

afterEach(cleanup);

describe("TableTimestamp", () => {
  it("uses the compact, non-wrapping observability table treatment and tooltip", async () => {
    const value = "2026-08-07T10:24:00.000Z";
    render(
      <TooltipProvider delay={0}>
        <TableTimestamp value={value} />
      </TooltipProvider>,
    );

    const timestamp = screen.getByText(formatTableTimestamp(value));
    expect(timestamp.classList.contains("whitespace-nowrap")).toBe(true);
    expect(timestamp.classList.contains("text-xs")).toBe(true);
    expect(timestamp.getAttribute("title")).toBeNull();

    fireEvent.focus(timestamp);
    expect(await screen.findByText(formatFullTimestamp(value))).toBeTruthy();
    expect(await screen.findByText(value)).toBeTruthy();
  });

  it("keeps an invalid timestamp visible", () => {
    expect(formatTableTimestamp("unknown")).toBe("unknown");
    expect(formatFullTimestamp("unknown")).toBe("unknown");
  });
});
