import { ButtonPrimitive } from "@lens/ui/components/button";
import { TooltipProvider } from "@lens/ui/components/tooltip";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(cleanup);

const hint = () => document.querySelector('[data-slot="tooltip-content"]');

function renderHint(children: ReactElement) {
  return render(<TooltipProvider delay={0}>{children}</TooltipProvider>);
}

describe("WithTooltip", () => {
  it("keeps the trigger's own accessible name and adds an explanation", async () => {
    renderHint(
      <WithTooltip delay={0} description="Opens the filter sidebar" label="Show filters">
        <ButtonPrimitive aria-label="Show filters" type="button">
          <span aria-hidden="true">icon</span>
        </ButtonPrimitive>
      </WithTooltip>,
    );

    const trigger = screen.getByRole("button", { name: "Show filters" });
    trigger.focus();
    await waitFor(() => expect(hint()?.textContent).toContain("Opens the filter sidebar"));

    expect(screen.getByRole("button", { name: "Show filters" })).toBe(trigger);
  });

  it("renders a disabled trigger untouched, because a hint could never open", () => {
    const { container } = renderHint(
      <WithTooltip label="Next trace">
        <ButtonPrimitive aria-label="Next trace" disabled type="button">
          next
        </ButtonPrimitive>
      </WithTooltip>,
    );
    expect(container.querySelector("button")?.disabled).toBe(true);
    expect(hint()).toBeNull();
  });

  it("does not change the trigger element or swallow its click", () => {
    const onLinkClick = vi.fn();
    const onButtonClick = vi.fn();
    renderHint(
      <>
        <WithTooltip label="Open trace">
          <a aria-label="Open trace one" href="/trace/1" onClick={onLinkClick}>
            trace
          </a>
        </WithTooltip>
        <WithTooltip label="Do it">
          <ButtonPrimitive aria-label="Do it" type="button" onClick={onButtonClick}>
            go
          </ButtonPrimitive>
        </WithTooltip>
      </>,
    );

    fireEvent.click(screen.getByRole("link", { name: "Open trace one" }));
    fireEvent.click(screen.getByRole("button", { name: "Do it" }));
    expect(onLinkClick).toHaveBeenCalledTimes(1);
    expect(onButtonClick).toHaveBeenCalledTimes(1);
  });

  it("shows the keyboard hint next to the label", async () => {
    renderHint(
      <WithTooltip delay={0} label="Next trace" shortcut="↓">
        <ButtonPrimitive aria-label="Next trace" type="button">
          next
        </ButtonPrimitive>
      </WithTooltip>,
    );
    screen.getByRole("button", { name: "Next trace" }).focus();
    await waitFor(() => expect(hint()?.textContent).toContain("↓"));
  });
});
