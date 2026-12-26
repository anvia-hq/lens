import { useState } from "react";
import type { TracesState } from "../hooks/use-traces";
import { DataDeletionDialog } from "./data-deletion-dialog";
import { FilterPanelPanelGroup } from "./filter-panel-panel-group";
import { LiveBadge } from "./live-badge";
import { TraceExplorerTable } from "./trace-explorer-table";
import { TraceFilterPanel } from "./trace-filter-panel";
import { TracePeekDrawer } from "./trace-peek-drawer";
import { hasManageAccess } from "../../../utils/access";
import { TimeRangeSelector } from "./time-range-selector";

export function TracesView({ state }: { state: TracesState }) {
  const [deleting, setDeleting] = useState<string[]>([]);
  const [peekedTraceId, setPeekedTraceId] = useState<string | null>(null);
  const {
    activeFilterCount,
    autoExpandedFrom,
    clearFilters,
    clearTraceSelection,
    compareSelectedTraces,
    facets,
    filterPanelCollapsed,
    filters,
    lastEventAt,
    mobileFiltersOpen,
    refreshInterval,
    searchDraft,
    selectedTraceIds,
    setFilterPanelCollapsed,
    setFilters,
    setMobileFiltersOpen,
    setRefreshInterval,
    setSearchDraft,
    toggleTraceSelection,
    toggleVisibleTraceSelection,
    traces,
    deletions,
  } = state;
  const data = traces.data
    ? {
        ...traces.data,
        items: traces.data.items.filter((trace) => !deletions.pendingIds.has(trace.traceId)),
      }
    : undefined;
  const table = (
    <TraceExplorerTable
      filters={filters}
      searchDraft={searchDraft}
      onSearchChange={setSearchDraft}
      data={data}
      loading={traces.isLoading}
      error={traces.error}
      activeFilterCount={activeFilterCount}
      autoExpandedFrom={autoExpandedFrom}
      lastEventAt={lastEventAt}
      onClearFilters={clearFilters}
      onOpenMobileFilters={() => setMobileFiltersOpen(true)}
      onChange={(changes, resetPage) => setFilters(changes, resetPage)}
      selectedTraceIds={selectedTraceIds}
      onClearSelection={clearTraceSelection}
      onCompare={compareSelectedTraces}
      onTraceSelectionChange={toggleTraceSelection}
      onVisibleSelectionChange={toggleVisibleTraceSelection}
      canManage={hasManageAccess(state.project.role)}
      onDelete={setDeleting}
      activeTraceId={peekedTraceId ?? undefined}
      onPeekTrace={setPeekedTraceId}
      actions={
        <>
          <TimeRangeSelector value={filters} onChange={(changes) => setFilters(changes)} />
          <LiveBadge interval={refreshInterval} onIntervalChange={setRefreshInterval} />
        </>
      }
    />
  );
  const filterPanel = (
    <TraceFilterPanel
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
        mobileFiltersLabel="Trace filters"
        mobileFiltersOpen={mobileFiltersOpen}
        storageKey="traces"
        table={table}
        onFilterPanelCollapsedChange={setFilterPanelCollapsed}
        onMobileFiltersOpenChange={setMobileFiltersOpen}
      />
      <DataDeletionDialog
        entityType="trace"
        ids={deleting}
        pending={deletions.create.isPending}
        onOpenChange={(open) => !open && setDeleting([])}
        onConfirm={() =>
          deletions.create.mutate(deleting, {
            onSuccess: () => {
              state.clearTraceSelection();
              setDeleting([]);
            },
          })
        }
      />
      <TracePeekDrawer
        projectId={state.project.id}
        traces={data?.items ?? []}
        selectedTraceId={peekedTraceId}
        onSelectTrace={setPeekedTraceId}
      />
    </>
  );
}
