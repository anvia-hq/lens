import { useState } from "react";
import type { SessionsState } from "../hooks/use-sessions";
import { DataDeletionDialog } from "./data-deletion-dialog";
import { FilterPanelPanelGroup } from "./filter-panel-panel-group";
import { LiveBadge } from "./live-badge";
import { SessionExplorerTable } from "./session-explorer-table";
import { SessionFilterPanel } from "./session-filter-panel";
import { hasManageAccess } from "../../../utils/access";
import { TimeRangeSelector } from "./time-range-selector";

export function SessionsView({ state }: { state: SessionsState }) {
  const [deleting, setDeleting] = useState<string[]>([]);
  const canManage = hasManageAccess(state.project.role);
  const {
    activeFilterCount,
    autoExpandedFrom,
    clearFilters,
    clearSessionSelection,
    deletions,
    facets,
    filterPanelCollapsed,
    filters,
    lastEventAt,
    mobileFiltersOpen,
    refreshInterval,
    searchDraft,
    selectedSessionIds,
    sessions,
    setFilterPanelCollapsed,
    setFilters,
    setMobileFiltersOpen,
    setRefreshInterval,
    setSearchDraft,
    toggleSessionSelection,
    toggleVisibleSessionSelection,
  } = state;
  const data = sessions.data
    ? {
        ...sessions.data,
        items: sessions.data.items.filter(
          (session) => !deletions.pendingIds.has(session.sessionId),
        ),
      }
    : undefined;
  const table = (
    <SessionExplorerTable
      filters={filters}
      searchDraft={searchDraft}
      onSearchChange={setSearchDraft}
      data={data}
      loading={sessions.isLoading}
      error={sessions.error}
      activeFilterCount={activeFilterCount}
      autoExpandedFrom={autoExpandedFrom}
      lastEventAt={lastEventAt}
      onClearFilters={clearFilters}
      onOpenMobileFilters={() => setMobileFiltersOpen(true)}
      onChange={(changes, resetPage) => setFilters(changes, resetPage)}
      selectedSessionIds={canManage ? selectedSessionIds : undefined}
      onSelectionChange={canManage ? toggleSessionSelection : undefined}
      onVisibleSelectionChange={canManage ? toggleVisibleSessionSelection : undefined}
      onDelete={setDeleting}
      canManage={canManage}
      actions={
        <>
          <TimeRangeSelector value={filters} onChange={(changes) => setFilters(changes)} />
          <LiveBadge interval={refreshInterval} onIntervalChange={setRefreshInterval} />
        </>
      }
    />
  );
  const filterPanel = (
    <SessionFilterPanel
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
        mobileFiltersLabel="Thread filters"
        mobileFiltersOpen={mobileFiltersOpen}
        storageKey="threads"
        table={table}
        onFilterPanelCollapsedChange={setFilterPanelCollapsed}
        onMobileFiltersOpenChange={setMobileFiltersOpen}
      />
      <DataDeletionDialog
        entityType="session"
        ids={deleting}
        pending={deletions.create.isPending}
        onOpenChange={(open) => !open && setDeleting([])}
        onConfirm={() =>
          deletions.create.mutate(deleting, {
            onSuccess: () => {
              clearSessionSelection();
              setDeleting([]);
            },
          })
        }
      />
    </>
  );
}
