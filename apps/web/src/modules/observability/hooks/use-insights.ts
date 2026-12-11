import type {
  InsightCategory,
  InsightSeverity,
  MetricsRangePreset,
  ProjectInsights,
} from "@lens/contracts";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../../lib/api";
import type { OverviewSearch } from "../types";
import { adaptiveRefreshInterval, refreshMilliseconds } from "../utils";
import { suggestOverviewRange } from "../utils/overview-range";
import { useObservabilityProject } from "./use-observability-project";
import { useRefreshInterval } from "./use-stored-state";

export type InsightSeverityFilter = "all" | InsightSeverity;
export type InsightCategoryFilter = "all" | InsightCategory;

const manualInsightsRangeProjects = new Set<string>();

export function useInsights() {
  const { project } = useObservabilityProject();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as OverviewSearch;
  const range = search.range ?? "24h";

  const [refreshInterval, setRefreshInterval] = useRefreshInterval(
    "insights",
    adaptiveRefreshInterval(range),
  );
  const [rangeChanged, setRangeChanged] = useState(range);
  const [severityFilter, setSeverityFilter] = useState<InsightSeverityFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<InsightCategoryFilter>("all");
  const [autoExpanded, setAutoExpanded] = useState<{
    projectId: string;
    from: MetricsRangePreset;
  } | null>(null);
  const handledAutoExpandProjectRef = useRef<string | null>(null);

  const [projectChanged, setProjectChanged] = useState(project.id);

  useEffect(() => {
    if (projectChanged === project.id) return;

    setProjectChanged(project.id);
    setSeverityFilter("all");
    setCategoryFilter("all");
  }, [project.id, projectChanged]);

  useEffect(() => {
    if (rangeChanged === range) return;

    setRangeChanged(range);
    setRefreshInterval(adaptiveRefreshInterval(range));
  }, [range, rangeChanged, setRefreshInterval]);

  const insights = useQuery({
    queryKey: ["insights", project.id, range],
    queryFn: ({ signal }) =>
      api<ProjectInsights>(`/api/v1/projects/${project.id}/insights?range=${range}`, { signal }),
    refetchInterval: refreshMilliseconds(refreshInterval),
  });

  useEffect(() => {
    if (insights.isLoading || !insights.data || range !== "24h") return;

    if (manualInsightsRangeProjects.has(project.id)) {
      handledAutoExpandProjectRef.current = project.id;
      return;
    }

    if (handledAutoExpandProjectRef.current === project.id) return;

    handledAutoExpandProjectRef.current = project.id;

    if (insights.data.scannedTraces > 0 || insights.data.items.length > 0) return;

    const suggested = suggestOverviewRange("24h", insights.data.lastEventAt);

    if (suggested === null) return;

    setAutoExpanded({ projectId: project.id, from: "24h" });
    void navigate({
      to: "/$projectId/insights",
      params: { projectId: project.id },
      search: { range: suggested },
      replace: true,
    });
  }, [insights.data, insights.isLoading, navigate, project.id, range]);

  const setRange = (nextRange: MetricsRangePreset) => {
    manualInsightsRangeProjects.add(project.id);
    handledAutoExpandProjectRef.current = project.id;
    setAutoExpanded(null);
    void navigate({
      to: "/$projectId/insights",
      params: { projectId: project.id },
      search: { range: nextRange },
      replace: true,
    });
  };

  const availableCategories = useMemo(
    () => Array.from(new Set((insights.data?.items ?? []).map((item) => item.category))),
    [insights.data?.items],
  );
  const effectiveCategoryFilter: InsightCategoryFilter =
    categoryFilter === "all" ||
    availableCategories.length <= 1 ||
    !availableCategories.includes(categoryFilter)
      ? "all"
      : categoryFilter;

  const filteredItems = useMemo(() => {
    const items = insights.data?.items ?? [];
    return items.filter((item) => {
      if (severityFilter !== "all" && item.severity !== severityFilter) return false;

      if (effectiveCategoryFilter !== "all" && item.category !== effectiveCategoryFilter) {
        return false;
      }

      return true;
    });
  }, [effectiveCategoryFilter, insights.data?.items, severityFilter]);

  const autoExpandedFrom = autoExpanded?.projectId === project.id ? autoExpanded.from : null;

  return {
    autoExpandedFrom,
    categoryFilter: effectiveCategoryFilter,
    filteredItems,
    insights,
    project,
    range,
    refreshInterval,
    setCategoryFilter,
    setRange,
    setRefreshInterval,
    setSeverityFilter,
    severityFilter,
    value: insights.data,
  };
}

export type InsightsState = ReturnType<typeof useInsights>;
