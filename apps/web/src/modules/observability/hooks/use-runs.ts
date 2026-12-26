import type { RunFacets, RunListItem } from "@lens/contracts";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import type { ResolvedRunsSearch } from "../types";
import { runActiveFilterCount } from "../utils";
import { useExplorer } from "./use-explorer";
import { useObservabilityProject } from "./use-observability-project";

export function useRuns() {
  const { project } = useObservabilityProject();
  const navigate = useNavigate();
  const filters = useSearch({ strict: false }) as ResolvedRunsSearch;
  const [peekedRun, setPeekedRun] = useState<{ traceId: string; spanId: string } | null>(null);
  const navigateToRuns = useCallback(
    (search: ResolvedRunsSearch) =>
      void navigate({
        to: "/$projectId/runs",
        params: { projectId: project.id },
        search,
        replace: true,
      }),
    [navigate, project.id],
  );
  const requestFilters = {
    observationKind: filters.observationKinds,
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
  const { list, state } = useExplorer<RunListItem, RunFacets, ResolvedRunsSearch>({
    projectId: project.id,
    resource: "runs",
    facetsKey: "run-facets",
    preferenceKey: "runs",
    filters,
    requestFilters,
    activeFilterCount: runActiveFilterCount(filters),
    navigate: navigateToRuns,
  });
  const clearFilters = () =>
    state.setFilters({
      observationKinds: [],
      statuses: [],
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

  return {
    ...state,
    clearFilters,
    project,
    runs: list,
    peekedRun,
    setPeekedRun,
  };
}

export type RunsState = ReturnType<typeof useRuns>;
