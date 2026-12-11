import type { EvaluationFacets, EvaluationResult, Page } from "@lens/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { api, queryString } from "../../../lib/api";
import type { EvaluationResultsSearch, ResolvedEvaluationResultsSearch } from "../types";
import {
  evaluationResultActiveFilterCount,
  refreshMilliseconds,
  timeRangeForPreset,
} from "../utils";
import { useObservabilityProject } from "./use-observability-project";
import { useProjectRangeFallback } from "./use-project-range-fallback";
import { isBoolean, useRefreshInterval, useStoredState } from "./use-stored-state";

export function useEvaluations() {
  const { project } = useObservabilityProject();
  const navigate = useNavigate();
  const filters = useSearch({ strict: false }) as ResolvedEvaluationResultsSearch;
  const [refreshInterval, setRefreshInterval] = useRefreshInterval("evaluation-results", "5s");
  const [filterPanelCollapsed, setFilterPanelCollapsed] = useStoredState(
    "filter-panel-collapsed:evaluation-results",
    false,
    isBoolean,
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [searchDraft, setSearchDraft] = useState(filters.search ?? "");
  const navigateFilters = useCallback(
    (changes: Partial<EvaluationResultsSearch>, resetPage = true) => {
      void navigate({
        to: "/$projectId/evaluations/results",
        params: { projectId: project.id },
        search: { ...filters, ...changes, page: resetPage ? 1 : (changes.page ?? filters.page) },
        replace: true,
      });
    },
    [filters, navigate, project.id],
  );

  const requestFilters = {
    suite: filters.suites,
    metric: filters.metrics,
    outcome: filters.outcomes,
    source: filters.sources,
    environment: filters.environments,
    release: filters.releases,
    search: filters.search,
  };
  const evaluations = useQuery({
    queryKey: [
      "evaluations",
      project.id,
      filters.range,
      requestFilters,
      filters.page,
      filters.pageSize,
      filters.sort,
      filters.order,
    ],
    queryFn: ({ signal }) =>
      api<Page<EvaluationResult>>(
        `/api/v1/projects/${project.id}/evaluations?${queryString({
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
    queryKey: ["evaluation-facets", project.id, filters.range, requestFilters],
    queryFn: ({ signal }) =>
      api<EvaluationFacets>(
        `/api/v1/projects/${project.id}/evaluations/facets?${queryString({
          ...requestFilters,
          ...timeRangeForPreset(filters.range),
        })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
    refetchInterval: refreshMilliseconds(refreshInterval),
  });
  const activeFilterCount = evaluationResultActiveFilterCount(filters);
  const { autoExpandedFrom, lastEventAt, markManualRangeChange } = useProjectRangeFallback({
    scope: "evaluations",
    projectId: project.id,
    range: filters.range,
    isLoading: evaluations.isLoading || evaluations.isPlaceholderData,
    isEmpty: evaluations.data !== undefined && evaluations.data.total === 0,
    hasActiveFilters: activeFilterCount > 0,
    onAutoExpand: (range) => navigateFilters({ range }),
  });
  const setFilters = useCallback(
    (changes: Partial<EvaluationResultsSearch>, resetPage = true) => {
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
  }, [filters.search, searchDraft, setFilters]);
  const clearFilters = () =>
    setFilters({
      suites: [],
      metrics: [],
      outcomes: [],
      sources: [],
      environments: [],
      releases: [],
      search: undefined,
    });

  return {
    activeFilterCount,
    autoExpandedFrom,
    clearFilters,
    evaluations,
    facets,
    filterPanelCollapsed,
    filters,
    lastEventAt,
    mobileFiltersOpen,
    project,
    refreshInterval,
    searchDraft,
    setFilterPanelCollapsed,
    setFilters,
    setMobileFiltersOpen,
    setRefreshInterval,
    setSearchDraft,
  };
}

export type EvaluationsState = ReturnType<typeof useEvaluations>;
