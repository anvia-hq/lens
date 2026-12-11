import { createFileRoute } from "@tanstack/react-router";
import { InsightsView } from "../../modules/observability/components/insights-view";
import { useInsights } from "../../modules/observability/hooks/use-insights";
import type { OverviewSearch } from "../../modules/observability/types";
import { validateOverviewSearch } from "../../modules/observability/utils";
import { restoreSavedFilters } from "../../modules/observability/utils/saved-filters";

export const Route = createFileRoute("/$projectId/insights")({
  validateSearch: (search: Record<string, unknown>): OverviewSearch =>
    validateOverviewSearch(search),
  beforeLoad: restoreSavedFilters("insights", "/$projectId/insights"),
  component: InsightsPage,
});

function InsightsPage() {
  const state = useInsights();
  return <InsightsView state={state} />;
}
