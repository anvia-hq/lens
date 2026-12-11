import type { Metrics, MetricsRangePreset } from "@lens/contracts";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../lib/api";
import type { OverviewSearch } from "../types";
import { adaptiveRefreshInterval, refreshMilliseconds } from "../utils";
import { suggestOverviewRange } from "../utils/overview-range";
import { useObservabilityProject } from "./use-observability-project";
import { useRefreshInterval } from "./use-stored-state";

const manualOverviewRangeProjects = new Set<string>();

export function useOverview() {
  const { project } = useObservabilityProject();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as OverviewSearch;

  const [refreshInterval, setRefreshInterval] = useRefreshInterval(
    "overview",
    adaptiveRefreshInterval(search.range),
  );
  const [rangeChanged, setRangeChanged] = useState(search.range);
  const [autoExpanded, setAutoExpanded] = useState<{
    projectId: string;
    from: MetricsRangePreset;
  } | null>(null);
  const handledAutoExpandProjectRef = useRef<string | null>(null);

  useEffect(() => {
    if (rangeChanged === search.range) return;

    setRangeChanged(search.range);
    setRefreshInterval(adaptiveRefreshInterval(search.range));
  }, [rangeChanged, search.range, setRefreshInterval]);

  const metrics = useQuery({
    queryKey: ["metrics", project.id, search.range],
    queryFn: () => api<Metrics>(`/api/v1/projects/${project.id}/metrics?range=${search.range}`),
    refetchInterval: refreshMilliseconds(refreshInterval),
  });

  useEffect(() => {
    if (metrics.isLoading || !metrics.data || search.range !== "24h") return;

    if (manualOverviewRangeProjects.has(project.id)) {
      handledAutoExpandProjectRef.current = project.id;
      return;
    }

    if (handledAutoExpandProjectRef.current === project.id) return;

    handledAutoExpandProjectRef.current = project.id;

    if (metrics.data.current.traces > 0) return;

    const suggested = suggestOverviewRange("24h", metrics.data.lastEventAt);

    if (suggested === null) return;

    setAutoExpanded({ projectId: project.id, from: "24h" });
    void navigate({
      to: "/$projectId",
      params: { projectId: project.id },
      search: { range: suggested },
      replace: true,
    });
  }, [metrics.data, metrics.isLoading, navigate, project.id, search.range]);

  const setRange = (range: MetricsRangePreset) => {
    manualOverviewRangeProjects.add(project.id);
    handledAutoExpandProjectRef.current = project.id;
    setAutoExpanded(null);
    void navigate({
      to: "/$projectId",
      params: { projectId: project.id },
      search: { range },
      replace: true,
    });
  };

  const autoExpandedFrom = autoExpanded?.projectId === project.id ? autoExpanded.from : null;

  return {
    autoExpandedFrom,
    metrics,
    project,
    refreshInterval,
    search,
    setRange,
    setRefreshInterval,
    value: metrics.data,
  };
}

export type OverviewState = ReturnType<typeof useOverview>;
