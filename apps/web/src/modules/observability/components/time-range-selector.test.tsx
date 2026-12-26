import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TimeRangeSelector } from "./time-range-selector";

const from = new Date(2026, 0, 5, 14, 0).toISOString();
const to = new Date(2026, 0, 5, 16, 30, 59, 999).toISOString();

describe("TimeRangeSelector", () => {
  afterEach(cleanup);

  it("applies edited times to the chosen day", async () => {
    const onChange = vi.fn();
    render(<TimeRangeSelector value={{ range: "24h", from, to }} onChange={onChange} />);

    expect(screen.getByRole("button", { name: "24h" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: /^Custom time range: / }));
    fireEvent.change(await screen.findByLabelText("End time"), { target: { value: "15:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(onChange).toHaveBeenCalledWith({
      from,
      to: new Date(2026, 0, 5, 15, 0, 59, 999).toISOString(),
    });
  });

  it("cannot apply a period without a day", async () => {
    render(<TimeRangeSelector value={{ range: "24h" }} onChange={() => undefined} />);

    fireEvent.click(screen.getByRole("button", { name: "Custom time range" }));
    const apply = await screen.findByRole<HTMLButtonElement>("button", { name: "Apply" });
    expect(apply.disabled).toBe(true);
  });

  it("cannot apply a period that ends before it starts", async () => {
    render(<TimeRangeSelector value={{ range: "24h", from, to }} onChange={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: /^Custom time range: / }));
    fireEvent.change(await screen.findByLabelText("End time"), { target: { value: "13:00" } });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Apply" }).disabled).toBe(true);
    expect(screen.getByText("The end must be after the start.")).toBeTruthy();
  });

  it("switches back to a preset", () => {
    const onChange = vi.fn();
    render(<TimeRangeSelector value={{ range: "24h", from, to }} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "7d" }));
    expect(onChange).toHaveBeenCalledWith({ range: "7d" });
  });
});
