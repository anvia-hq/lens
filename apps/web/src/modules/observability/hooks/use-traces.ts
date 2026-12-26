import type { TraceFacets, TraceListItem } from "@lens/contracts";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";
import type { ResolvedTracesSearch } from "../types";
import { traceActiveFilterCount } from "../utils";
import { useDataDeletions } from "./use-data-deletions";
import { useExplorer } from "./use-explorer";
import { useObservabilityProject } from "./use-observability-project";
import { useRowSelection } from "./use-row-selection";

export function useTraces() {
  const { project } = useObservabilityProject();
  const navigate = useNavigate();
  const filters = useSearch({ strict: false }) as ResolvedTracesSearch;
  const selection = useRowSelection();
  const deletions = useDataDeletions(project.id, "trace");
  const navigateToTraces = useCallback(
    (search: ResolvedTracesSearch) =>
      void navigate({
        to: "/$projectId/traces",
        params: { projectId: project.id },
        search,
        replace: true,
      }),
    [navigate, project.id],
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
  const { list, state } = useExplorer<TraceListItem, TraceFacets, ResolvedTracesSearch>({
    projectId: project.id,
    resource: "traces",
    facetsKey: "trace-facets",
    preferenceKey: "traces",
    filters,
    requestFilters,
    activeFilterCount: traceActiveFilterCount(filters),
    navigate: navigateToTraces,
  });
  const clearFilters = () =>
    state.setFilters({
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
  const compareSelectedTraces = () => {
    if (selection.selectedIds.length < 2 || selection.selectedIds.length > 4) return;

    void navigate({
      to: "/$projectId/traces/compare",
      params: { projectId: project.id },
      search: { traceIds: selection.selectedIds },
    });
  };

  return {
    ...state,
    clearFilters,
    project,
    traces: list,
    deletions,
    compareSelectedTraces,
    clearTraceSelection: selection.clear,
    selectedTraceIds: selection.selectedIds,
    toggleTraceSelection: selection.toggle,
    toggleVisibleTraceSelection: selection.toggleVisible,
  };
}

export type TracesState = ReturnType<typeof useTraces>;
