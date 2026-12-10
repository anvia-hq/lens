import type { ReactNode } from "react";
import { FilterPanelPanelGroup } from "./filter-panel-panel-group";

/**
 * Evaluation pages share the observability filter layout, including the collapsed rail tooltip and
 * the persisted drag width, so they cannot drift from Traces, Runs and Threads.
 */
export function EvaluationExplorerLayout(props: {
  /** Storage suffix: `evaluation-results` or `evaluation-runs`. */
  storageKey: string;
  activeFilterCount: number;
  filterPanel: ReactNode;
  filterPanelCollapsed: boolean;
  mobileFiltersOpen: boolean;
  table: ReactNode;
  onFilterPanelCollapsedChange: (collapsed: boolean) => void;
  onMobileFiltersOpenChange: (open: boolean) => void;
}) {
  return (
    <FilterPanelPanelGroup
      activeFilterCount={props.activeFilterCount}
      filterPanel={props.filterPanel}
      filterPanelCollapsed={props.filterPanelCollapsed}
      mobileFiltersLabel="Evaluation filters"
      mobileFiltersOpen={props.mobileFiltersOpen}
      storageKey={props.storageKey}
      table={props.table}
      onFilterPanelCollapsedChange={props.onFilterPanelCollapsedChange}
      onMobileFiltersOpenChange={props.onMobileFiltersOpenChange}
    />
  );
}
