import type {
  EvaluationOverview,
  EvaluationRunDetail,
  EvaluationRunFacets,
  EvaluationRunSummary,
  Page,
} from "@lens/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { api, queryString } from "../../../lib/api";
import type { EvaluationRunsSearch, ResolvedEvaluationRunsSearch } from "../types";
import { evaluationRunActiveFilterCount, refreshMilliseconds, requestTimeRange } from "../utils";
import { savedFiltersSearch } from "../utils/saved-filters";
import { useDataDeletions } from "./use-data-deletions";
import { useObservabilityProject } from "./use-observability-project";
import {
  activePreset,
  applyTimeRange,
  changesTimeRange,
  timeRangeKey,
} from "../utils/custom-range";
import { useProjectRangeFallback } from "./use-project-range-fallback";
import { useSearchDraft } from "./use-search-draft";
import { isBoolean, useRefreshInterval, useStoredState } from "./use-stored-state";

export function useEvaluationRuns() {
  const { project } = useObservabilityProject();
  const filters = useSearch({ strict: false }) as ResolvedEvaluationRunsSearch;
  const navigate = useNavigate();
  const [refreshInterval, setRefreshInterval] = useRefreshInterval("evaluation-runs", "5s");
  const [filterPanelCollapsed, setFilterPanelCollapsed] = useStoredState(
    "filter-panel-collapsed:evaluation-runs",
    false,
    isBoolean,
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [selectedRuns, setSelectedRuns] = useState<EvaluationRunSummary[]>([]);
  const deletions = useDataDeletions(project.id, "evaluation_run");
  const navigateFilters = useCallback(
    (changes: Partial<EvaluationRunsSearch>, resetPage = true) => {
      void navigate({
        to: "/$projectId/evaluations/runs",
        params: { projectId: project.id },
        search: { ...filters, ...changes, page: resetPage ? 1 : (changes.page ?? filters.page) },
        replace: true,
      });
    },
    [filters, navigate, project.id],
  );

  const requestFilters = {
    suite: filters.suites,
    status: filters.statuses,
    environment: filters.environments,
    release: filters.releases,
    search: filters.search,
  };
  const runs = useQuery({
    queryKey: [
      "evaluation-runs",
      project.id,
      timeRangeKey(filters),
      requestFilters,
      filters.page,
      filters.pageSize,
      filters.sort,
      filters.order,
    ],
    queryFn: ({ signal }) =>
      api<Page<EvaluationRunSummary>>(
        `/api/v1/projects/${project.id}/evaluation-runs?${queryString({
          ...requestFilters,
          ...requestTimeRange(filters),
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
    queryKey: ["evaluation-run-facets", project.id, timeRangeKey(filters), requestFilters],
    queryFn: ({ signal }) =>
      api<EvaluationRunFacets>(
        `/api/v1/projects/${project.id}/evaluation-runs/facets?${queryString({
          ...requestFilters,
          ...requestTimeRange(filters),
        })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
    refetchInterval: refreshMilliseconds(refreshInterval),
  });
  const activeFilterCount = evaluationRunActiveFilterCount(filters);
  const { autoExpandedFrom, lastEventAt, markManualRangeChange } = useProjectRangeFallback({
    scope: "evaluation-runs",
    projectId: project.id,
    range: activePreset(filters),
    isLoading: runs.isLoading || runs.isPlaceholderData,
    isEmpty: runs.data !== undefined && runs.data.total === 0,
    hasActiveFilters: activeFilterCount > 0,
    onAutoExpand: (range) => navigateFilters({ range }),
  });
  const setFilters = useCallback(
    (changes: Partial<EvaluationRunsSearch>, resetPage = true) => {
      if (changesTimeRange(changes)) {
        markManualRangeChange();
      }

      navigateFilters(applyTimeRange(changes), resetPage);
    },
    [markManualRangeChange, navigateFilters],
  );
  const [searchDraft, setSearchDraft] = useSearchDraft(filters.search, setFilters);
  const overview = useQuery({
    queryKey: [
      "evaluation-overview",
      project.id,
      filters.range,
      filters.suites,
      filters.environments,
      filters.releases,
    ],
    queryFn: ({ signal }) =>
      api<EvaluationOverview>(
        `/api/v1/projects/${project.id}/evaluations/overview?${queryString({
          range: filters.range,
          suite: filters.suites,
          environment: filters.environments,
          release: filters.releases,
        })}`,
        { signal },
      ),
    enabled: overviewOpen,
    refetchInterval: refreshMilliseconds(refreshInterval),
  });

  const toggleRunSelection = (run: EvaluationRunSummary, selected: boolean) => {
    setSelectedRuns((current) => {
      if (!selected) return current.filter((item) => item.id !== run.id);

      if (current.some((item) => item.id === run.id) || current.length >= 100) return current;

      return [...current, run];
    });
  };
  const toggleVisibleRunSelection = (visible: EvaluationRunSummary[], selected: boolean) => {
    setSelectedRuns((current) => {
      if (!selected) {
        const ids = new Set(visible.map((run) => run.id));
        return current.filter((run) => !ids.has(run.id));
      }

      const next = new Map(current.map((run) => [run.id, run]));
      for (const run of visible) {
        if (next.size >= 100) break;

        next.set(run.id, run);
      }
      return [...next.values()];
    });
  };
  const compareSelectedRuns = () => {
    const roles = assignComparisonRuns(selectedRuns);

    if (roles === undefined) return;

    void navigate({
      to: "/$projectId/evaluations/compare",
      params: { projectId: project.id },
      search: { baselineRunId: roles.baseline.id, candidateRunId: roles.candidate.id },
    });
  };
  const clearFilters = () =>
    setFilters({
      statuses: [],
      suites: [],
      environments: [],
      releases: [],
      search: undefined,
    });

  return {
    activeFilterCount,
    autoExpandedFrom,
    clearFilters,
    compareSelectedRuns,
    deletions,
    facets,
    filterPanelCollapsed,
    filters,
    lastEventAt,
    mobileFiltersOpen,
    overview,
    overviewOpen,
    project,
    refreshInterval,
    runs,
    searchDraft,
    selectedRuns,
    setFilterPanelCollapsed,
    setFilters,
    setMobileFiltersOpen,
    setOverviewOpen,
    setRefreshInterval,
    setSearchDraft,
    toggleRunSelection,
    toggleVisibleRunSelection,
    clearRunSelection: () => setSelectedRuns([]),
  };
}

export function useEvaluationRunDetail(runId: string) {
  const { project } = useObservabilityProject();
  const search = useSearch({ from: "/$projectId/evaluations/runs/$runId" });
  const navigate = useNavigate();
  const deletions = useDataDeletions(project.id, "evaluation_run");
  const resultPage = search.page ?? 1;
  const setResultPage = useCallback(
    (page: number) => {
      void navigate({
        to: "/$projectId/evaluations/runs/$runId",
        params: { projectId: project.id, runId },
        search: { page, case: undefined },
      });
    },
    [navigate, project.id, runId],
  );
  const detail = useQuery({
    queryKey: ["evaluation-run", project.id, runId, resultPage],
    queryFn: ({ signal }) =>
      api<EvaluationRunDetail>(
        `/api/v1/projects/${project.id}/evaluation-runs/${encodeURIComponent(runId)}?page=${resultPage}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => (query.state.data?.run?.status === "running" ? 5_000 : false),
  });
  const selectCase = useCallback(
    (caseId: string | null) => {
      void navigate({
        to: "/$projectId/evaluations/runs/$runId",
        params: { projectId: project.id, runId },
        search: { ...search, case: caseId ?? undefined },
      });
    },
    [navigate, project.id, runId, search],
  );
  const deleteRun = () =>
    deletions.create.mutate([runId], {
      onSuccess: () =>
        void navigate({
          to: "/$projectId/evaluations/runs",
          params: { projectId: project.id },
          search: savedFiltersSearch,
        }),
    });
  return {
    resultPage,
    setResultPage,
    deleteRun,
    deletionPending: deletions.create.isPending,
    detail,
    project,
    search,
    selectCase,
  };
}

export type EvaluationRunsState = ReturnType<typeof useEvaluationRuns>;
export type EvaluationRunDetailState = ReturnType<typeof useEvaluationRunDetail>;

export function assignComparisonRuns(
  runs: EvaluationRunSummary[],
): { baseline: EvaluationRunSummary; candidate: EvaluationRunSummary } | undefined {
  if (runs.length !== 2) return undefined;

  if (
    runs.some((run) => run.status !== "completed") ||
    runs[0]?.suiteName !== runs[1]?.suiteName ||
    runs[0]?.environment !== runs[1]?.environment
  )
    return undefined;

  const [baseline, candidate] = runs.toSorted(
    (left, right) => Date.parse(left.startedAt) - Date.parse(right.startedAt),
  );
  return baseline === undefined || candidate === undefined ? undefined : { baseline, candidate };
}
