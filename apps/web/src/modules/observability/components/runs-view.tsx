import type { RunsState } from "../hooks/use-runs";
import { FilterPanelPanelGroup } from "./filter-panel-panel-group";
import { LiveBadge } from "./live-badge";
import { RangeSelector } from "./range-selector";
import { RunExplorerTable } from "./run-explorer-table";
import { RunFilterPanel } from "./run-filter-panel";
import { RunPeekDrawer } from "./run-peek-drawer";

export function RunsView({ state }: { state: RunsState }) {
  const {
    activeFilterCount,
    autoExpandedFrom,
    clearFilters,
    facets,
    filterPanelCollapsed,
    filters,
    lastEventAt,
    mobileFiltersOpen,
    peekedRun,
    project,
    refreshInterval,
    runs,
    searchDraft,
    setFilterPanelCollapsed,
    setFilters,
    setMobileFiltersOpen,
    setPeekedRun,
    setRefreshInterval,
    setSearchDraft,
  } = state;

  const table = (
    <RunExplorerTable
      filters={filters}
      searchDraft={searchDraft}
      onSearchChange={setSearchDraft}
      data={runs.data}
      loading={runs.isLoading}
      error={runs.error}
      activeFilterCount={activeFilterCount}
      autoExpandedFrom={autoExpandedFrom}
      lastEventAt={lastEventAt}
      onClearFilters={clearFilters}
      onOpenMobileFilters={() => setMobileFiltersOpen(true)}
      onChange={(changes, resetPage) => setFilters(changes, resetPage)}
      activeSpanId={peekedRun?.spanId}
      onSelectRun={(run) => setPeekedRun({ traceId: run.traceId, spanId: run.spanId })}
      actions={
        <>
          <RangeSelector value={filters.range} onChange={(value) => setFilters({ range: value })} />
          <LiveBadge interval={refreshInterval} onIntervalChange={setRefreshInterval} />
        </>
      }
    />
  );

  const filterPanel = (
    <RunFilterPanel
      filters={filters}
      facets={facets.data}
      loading={facets.isLoading}
      error={facets.error}
      activeCount={activeFilterCount}
      onChange={(changes) => setFilters(changes)}
      onClear={clearFilters}
      onCollapse={() => setFilterPanelCollapsed(true)}
    />
  );

  return (
    <>
      <FilterPanelPanelGroup
        activeFilterCount={activeFilterCount}
        filterPanel={filterPanel}
        filterPanelCollapsed={filterPanelCollapsed}
        mobileFiltersLabel="Run filters"
        mobileFiltersOpen={mobileFiltersOpen}
        storageKey="runs"
        table={table}
        onFilterPanelCollapsedChange={setFilterPanelCollapsed}
        onMobileFiltersOpenChange={setMobileFiltersOpen}
      />
      <RunPeekDrawer
        projectId={project.id}
        runs={runs.data?.items ?? []}
        selected={peekedRun}
        onSelect={setPeekedRun}
      />
    </>
  );
}
