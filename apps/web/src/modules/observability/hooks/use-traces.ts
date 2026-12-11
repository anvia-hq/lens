import type { Page as PaginatedPage, TraceFacets, TraceListItem } from "@lens/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { api, queryString } from "../../../lib/api";
import type { ResolvedTracesSearch, TracesSearch } from "../types";
import { refreshMilliseconds, timeRangeForPreset, traceActiveFilterCount } from "../utils";
import { useDataDeletions } from "./use-data-deletions";
import { useObservabilityProject } from "./use-observability-project";
import { useProjectRangeFallback } from "./use-project-range-fallback";
import { isBoolean, useRefreshInterval, useStoredState } from "./use-stored-state";

export function useTraces() {
  const { project } = useObservabilityProject();
  const navigate = useNavigate();
  const filters = useSearch({ strict: false }) as ResolvedTracesSearch;
  const [refreshInterval, setRefreshInterval] = useRefreshInterval("traces", "5s");
  const [filterPanelCollapsed, setFilterPanelCollapsed] = useStoredState(
    "filter-panel-collapsed:traces",
    false,
    isBoolean,
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [searchDraft, setSearchDraft] = useState(filters.search ?? "");
  const [selectedTraceIds, setSelectedTraceIds] = useState<string[]>([]);
  const deletions = useDataDeletions(project.id, "trace");
  const navigateFilters = useCallback(
    (changes: Partial<TracesSearch>, resetPage = true) => {
      void navigate({
        to: "/$projectId/traces",
        params: { projectId: project.id },
        search: { ...filters, ...changes, page: resetPage ? 1 : (changes.page ?? filters.page) },
        replace: true,
      });
    },
    [filters, navigate, project.id],
  );
  const requestFilters = {
    review: filters.review,
    status: filters.statuses,
    service: filters.services,
    name: filters.names,
    model: filters.models,
    environment: filters.environments,
    release: filters.releases,
    version: filters.versions,
    serviceVersion: filters.serviceVersions,
    tag: filters.tags,
    userId: filters.userId,
    sessionId: filters.sessionId,
    traceId: filters.traceId,
    search: filters.search,
    minDurationMs: filters.minDurationMs,
    maxDurationMs: filters.maxDurationMs,
    minTotalTokens: filters.minTotalTokens,
    maxTotalTokens: filters.maxTotalTokens,
    minTotalCost: filters.minTotalCost,
    maxTotalCost: filters.maxTotalCost,
  };
  const traces = useQuery({
    queryKey: [
      "traces",
      project.id,
      filters.range,
      requestFilters,
      filters.page,
      filters.pageSize,
      filters.sort,
      filters.order,
    ],
    queryFn: ({ signal }) =>
      api<PaginatedPage<TraceListItem>>(
        `/api/v1/projects/${project.id}/traces?${queryString({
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
    queryKey: ["trace-facets", project.id, filters.range, requestFilters],
    queryFn: ({ signal }) =>
      api<TraceFacets>(
        `/api/v1/projects/${project.id}/traces/facets?${queryString({
          ...requestFilters,
          ...timeRangeForPreset(filters.range),
        })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
    refetchInterval: refreshMilliseconds(refreshInterval),
  });
  const activeFilterCount = traceActiveFilterCount(filters);
  const { autoExpandedFrom, lastEventAt, markManualRangeChange } = useProjectRangeFallback({
    scope: "traces",
    projectId: project.id,
    range: filters.range,
    isLoading: traces.isLoading || traces.isPlaceholderData,
    isEmpty: traces.data !== undefined && traces.data.total === 0,
    hasActiveFilters: activeFilterCount > 0,
    onAutoExpand: (range) => navigateFilters({ range }),
  });
  const setFilters = useCallback(
    (changes: Partial<TracesSearch>, resetPage = true) => {
      if (changes.range !== undefined) {
        markManualRangeChange();
      }

      navigateFilters(changes, resetPage);
    },
    [markManualRangeChange, navigateFilters],
  );
  useEffect(() => setSearchDraft(filters.search ?? ""), [filters.search]);
  useEffect(() => {
    if (searchDraft === (filters.search ?? "")) return;

    const timeout = window.setTimeout(
      () => setFilters({ search: searchDraft.trim() || undefined }),
      300,
    );
    return () => window.clearTimeout(timeout);
  }, [searchDraft, filters.search, setFilters]);
  const clearFilters = () =>
    setFilters({
      statuses: [],
      review: undefined,
      services: [],
      names: [],
      models: [],
      environments: [],
      releases: [],
      versions: [],
      serviceVersions: [],
      tags: [],
      userId: undefined,
      sessionId: undefined,
      traceId: undefined,
      search: undefined,
      minDurationMs: undefined,
      maxDurationMs: undefined,
      minTotalTokens: undefined,
      maxTotalTokens: undefined,
      minTotalCost: undefined,
      maxTotalCost: undefined,
    });
  const toggleTraceSelection = (traceId: string, selected: boolean) => {
    setSelectedTraceIds((current) => {
      if (!selected) return current.filter((item) => item !== traceId);

      if (current.includes(traceId) || current.length >= 100) return current;

      return [...current, traceId];
    });
  };
  const toggleVisibleTraceSelection = (traceIds: string[], selected: boolean) => {
    setSelectedTraceIds((current) => {
      if (!selected) return current.filter((item) => !traceIds.includes(item));

      const next = new Set(current);
      for (const id of traceIds) {
        if (next.size >= 100) break;

        next.add(id);
      }
      return [...next];
    });
  };
  const compareSelectedTraces = () => {
    if (selectedTraceIds.length < 2 || selectedTraceIds.length > 4) return;

    void navigate({
      to: "/$projectId/traces/compare",
      params: { projectId: project.id },
      search: { traceIds: selectedTraceIds },
    });
  };

  return {
    activeFilterCount,
    autoExpandedFrom,
    clearFilters,
    facets,
    filterPanelCollapsed,
    filters,
    lastEventAt,
    mobileFiltersOpen,
    project,
    refreshInterval,
    searchDraft,
    selectedTraceIds,
    clearTraceSelection: () => setSelectedTraceIds([]),
    compareSelectedTraces,
    deletions,
    setFilterPanelCollapsed,
    setFilters,
    setMobileFiltersOpen,
    setRefreshInterval,
    setSearchDraft,
    toggleTraceSelection,
    toggleVisibleTraceSelection,
    traces,
  };
}

export type TracesState = ReturnType<typeof useTraces>;
