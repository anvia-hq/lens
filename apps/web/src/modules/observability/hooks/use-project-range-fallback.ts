import type { Metrics, MetricsRangePreset } from "@lens/contracts";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../../lib/api";
import { suggestOverviewRange } from "../utils/overview-range";

const manualRangeOverrides = new Set<string>();

export function resetRangeFallbackOverrides() {
  manualRangeOverrides.clear();
}

export function useProjectRangeFallback(options: {
  scope: string;
  projectId: string;
  range: MetricsRangePreset | null;
  isLoading: boolean;
  isEmpty: boolean;
  hasActiveFilters: boolean;
  onAutoExpand: (range: MetricsRangePreset) => void;
}) {
  const { hasActiveFilters, isEmpty, isLoading, onAutoExpand, projectId, range, scope } = options;
  const overrideKey = `${scope}:${projectId}`;
  const [autoExpanded, setAutoExpanded] = useState<{
    projectId: string;
    from: MetricsRangePreset;
  } | null>(null);
  const handledProjectRef = useRef<string | null>(null);
  const onAutoExpandRef = useRef(onAutoExpand);
  onAutoExpandRef.current = onAutoExpand;

  const shouldCheckActivity =
    !isLoading && isEmpty && !hasActiveFilters && range !== null && range !== "30d";
  const activityQuery = useQuery({
    queryKey: ["metrics", projectId, "24h"],
    queryFn: ({ signal }) =>
      api<Metrics>(`/api/v1/projects/${projectId}/metrics?range=24h`, { signal }),
    enabled: shouldCheckActivity,
    staleTime: 30_000,
  });

  const lastEventAt = activityQuery.data?.lastEventAt ?? null;
  const hasRecentTraces24h = (activityQuery.data?.current?.traces ?? 0) > 0;

  useEffect(() => {
    if (isLoading || hasActiveFilters || range !== "24h") return;

    if (manualRangeOverrides.has(overrideKey)) {
      handledProjectRef.current = projectId;
      return;
    }

    if (!isEmpty) {
      handledProjectRef.current = projectId;
      return;
    }

    if (handledProjectRef.current === projectId) return;

    if (activityQuery.isLoading || activityQuery.data === undefined) return;

    handledProjectRef.current = projectId;

    if (hasRecentTraces24h) return;

    const suggested = suggestOverviewRange("24h", lastEventAt);

    if (suggested === null) return;

    setAutoExpanded({ projectId, from: "24h" });
    onAutoExpandRef.current(suggested);
  }, [
    activityQuery.data,
    activityQuery.isLoading,
    hasActiveFilters,
    hasRecentTraces24h,
    isEmpty,
    isLoading,
    lastEventAt,
    overrideKey,
    projectId,
    range,
  ]);

  const markManualRangeChange = useCallback(() => {
    manualRangeOverrides.add(overrideKey);
    handledProjectRef.current = projectId;
    setAutoExpanded(null);
  }, [overrideKey, projectId]);

  return {
    autoExpandedFrom: autoExpanded?.projectId === projectId ? autoExpanded.from : null,
    lastEventAt,
    markManualRangeChange,
  };
}
