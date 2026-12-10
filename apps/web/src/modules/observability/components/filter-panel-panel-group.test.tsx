// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FilterPanelPanelGroup } from "./filter-panel-panel-group";

afterEach(cleanup);

function renderGroup(props: Partial<Parameters<typeof FilterPanelPanelGroup>[0]> = {}) {
  return render(
    <FilterPanelPanelGroup
      activeFilterCount={0}
      filterPanel={<p>filter sidebar</p>}
      filterPanelCollapsed={false}
      mobileFiltersLabel="Trace filters"
      mobileFiltersOpen={false}
      storageKey="traces"
      table={<p>results table</p>}
      onFilterPanelCollapsedChange={vi.fn()}
      onMobileFiltersOpenChange={vi.fn()}
      {...props}
    />,
  );
}

describe("FilterPanelPanelGroup", () => {
  it("keeps the main landmark and renders both panes", () => {
    renderGroup();
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getAllByText("filter sidebar").length).toBeGreaterThan(0);
    expect(screen.getAllByText("results table").length).toBeGreaterThan(0);
  });

  it("re-opens the sidebar from the collapsed rail", () => {
    const onFilterPanelCollapsedChange = vi.fn();
    renderGroup({ filterPanelCollapsed: true, onFilterPanelCollapsedChange });
    fireEvent.click(screen.getByRole("button", { name: "Show filters" }));
    expect(onFilterPanelCollapsedChange).toHaveBeenCalledWith(false);
  });

  it("explains that hidden filters still apply", () => {
    renderGroup({ filterPanelCollapsed: true, activeFilterCount: 3 });
    expect(screen.getByText("3")).toBeTruthy();
  });
});
