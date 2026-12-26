import type { SessionFacets, SessionSummary } from "@lens/contracts";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";
import type { ResolvedSessionsSearch } from "../types";
import { sessionActiveFilterCount } from "../utils";
import { useDataDeletions } from "./use-data-deletions";
import { useExplorer } from "./use-explorer";
import { useObservabilityProject } from "./use-observability-project";
import { useRowSelection } from "./use-row-selection";

export function useSessions() {
  const { project } = useObservabilityProject();
  const navigate = useNavigate();
  const filters = useSearch({ strict: false }) as ResolvedSessionsSearch;
  const selection = useRowSelection();
  const deletions = useDataDeletions(project.id, "session");
  const navigateToSessions = useCallback(
    (search: ResolvedSessionsSearch) =>
      void navigate({
        to: "/$projectId/threads",
        params: { projectId: project.id },
        search,
        replace: true,
      }),
    [navigate, project.id],
  );
  const requestFilters = {
    status: filters.statuses,
    user: filters.users,
    service: filters.services,
    model: filters.models,
    environment: filters.environments,
    tag: filters.tags,
    search: filters.search,
    minDurationMs: filters.minDurationMs,
    maxDurationMs: filters.maxDurationMs,
    minTotalTokens: filters.minTotalTokens,
    maxTotalTokens: filters.maxTotalTokens,
    minTotalCost: filters.minTotalCost,
    maxTotalCost: filters.maxTotalCost,
  };
  const { list, state } = useExplorer<SessionSummary, SessionFacets, ResolvedSessionsSearch>({
    projectId: project.id,
    resource: "sessions",
    facetsKey: "session-facets",
    preferenceKey: "threads",
    filters,
    requestFilters,
    activeFilterCount: sessionActiveFilterCount(filters),
    navigate: navigateToSessions,
  });
  const clearFilters = () =>
    state.setFilters({
      statuses: [],
      users: [],
      services: [],
      models: [],
      environments: [],
      tags: [],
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
    sessions: list,
    deletions,
    clearSessionSelection: selection.clear,
    selectedSessionIds: selection.selectedIds,
    toggleSessionSelection: selection.toggle,
    toggleVisibleSessionSelection: selection.toggleVisible,
  };
}

export type SessionsState = ReturnType<typeof useSessions>;
