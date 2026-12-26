import type { MetricsRangePreset, Page as PaginatedPage } from "@lens/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { api, queryString } from "../../../lib/api";
import { refreshMilliseconds, timeRangeForPreset } from "../utils";
import { useProjectRangeFallback } from "./use-project-range-fallback";
import { useSearchDraft } from "./use-search-draft";
import { isBoolean, useRefreshInterval, useStoredState } from "./use-stored-state";

type ExplorerFilters = {
  range: MetricsRangePreset;
  search?: string;
  page: number;
  pageSize: number;
  sort: string;
  order: "asc" | "desc";
};

type ExplorerChanges<TFilters> = Partial<TFilters> & {
  range?: MetricsRangePreset;
  search?: string;
};

export function useExplorer<TItem, TFacets, TFilters extends ExplorerFilters>(options: {
  projectId: string;
  resource: "traces" | "runs" | "sessions";
  facetsKey: string;
  preferenceKey: string;
  filters: TFilters;
  requestFilters: Parameters<typeof queryString>[0];
  activeFilterCount: number;
  navigate: (search: TFilters) => void;
}) {
  const { activeFilterCount, filters, navigate, projectId, requestFilters, resource } = options;
  const [refreshInterval, setRefreshInterval] = useRefreshInterval(options.preferenceKey, "5s");
  const [filterPanelCollapsed, setFilterPanelCollapsed] = useStoredState(
    `filter-panel-collapsed:${resource}`,
    false,
    isBoolean,
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const navigateFilters = useCallback(
    (changes: ExplorerChanges<TFilters>, resetPage = true) =>
      navigate({
        ...filters,
        ...changes,
        page: resetPage ? 1 : (changes.page ?? filters.page),
      }),
    [filters, navigate],
  );

  const list = useQuery({
    queryKey: [
      resource,
      projectId,
      filters.range,
      requestFilters,
      filters.page,
      filters.pageSize,
      filters.sort,
      filters.order,
    ],
    queryFn: ({ signal }) =>
      api<PaginatedPage<TItem>>(
        `/api/v1/projects/${projectId}/${resource}?${queryString({
          ...requestFilters,
          ...timeRangeForPreset(filters.range),
          page: filters.page,
          pageSize: filters.pageSize,
          sort: filters.sort,
          order: filters.order,
        })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
    refetchInterval: refreshMilliseconds(refreshInterval),
  });
  const facets = useQuery({
    queryKey: [options.facetsKey, projectId, filters.range, requestFilters],
    queryFn: ({ signal }) =>
      api<TFacets>(
        `/api/v1/projects/${projectId}/${resource}/facets?${queryString({
          ...requestFilters,
          ...timeRangeForPreset(filters.range),
        })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
    refetchInterval: refreshMilliseconds(refreshInterval),
  });

  const { autoExpandedFrom, lastEventAt, markManualRangeChange } = useProjectRangeFallback({
    scope: options.preferenceKey,
    projectId,
    range: filters.range,
    isLoading: list.isLoading || list.isPlaceholderData,
    isEmpty: list.data !== undefined && list.data.total === 0,
    hasActiveFilters: activeFilterCount > 0,
    onAutoExpand: (range) => navigateFilters({ range } as ExplorerChanges<TFilters>),
  });
  const setFilters = useCallback(
    (changes: ExplorerChanges<TFilters>, resetPage = true) => {
      if (changes.range !== undefined) markManualRangeChange();

      navigateFilters(changes, resetPage);
    },
    [markManualRangeChange, navigateFilters],
  );
  const setSearch = useCallback(
    (changes: { search: string | undefined }) => setFilters(changes as ExplorerChanges<TFilters>),
    [setFilters],
  );
  const [searchDraft, setSearchDraft] = useSearchDraft(filters.search, setSearch);

  return {
    list,
    state: {
      activeFilterCount,
      autoExpandedFrom,
      facets,
      filterPanelCollapsed,
      filters,
      lastEventAt,
      mobileFiltersOpen,
      refreshInterval,
      searchDraft,
      setFilterPanelCollapsed,
      setFilters,
      setMobileFiltersOpen,
      setRefreshInterval,
      setSearchDraft,
    },
  };
}
