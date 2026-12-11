import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@lens/ui/components/breadcrumb";
import { SidebarTrigger } from "@lens/ui/components/sidebar";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { Link, useParams, useRouterState } from "@tanstack/react-router";
import { savedFiltersSearch } from "../modules/observability/utils/saved-filters";
import { useProject } from "../modules/projects/hooks/use-project";
import { shortId } from "../utils/format";

function getSectionLabel(
  isEvaluations: boolean,
  evaluationPage: string | undefined,
  section: string | undefined,
): string {
  if (isEvaluations) {
    switch (evaluationPage) {
      case "datasets":
        return "Datasets";
      case "results":
        return "Results";
      case "compare":
        return "Compare";
      case "gates":
        return "Quality gates";
      default:
        return "Experiments";
    }
  }

  switch (section) {
    case "insights":
      return "Insights";
    case "traces":
      return "Traces";
    case "runs":
      return "Runs";
    case "threads":
    case "sessions":
      return "Threads";
    case "users":
      return "Users";
    case "alerts":
      return "Alerts";
    case "prompts":
      return "Prompt Management";
    case "connect":
      return "Connect";
    case "settings":
      return "Project settings";
    default:
      return "Overview";
  }
}

function renderSectionLink(
  projectId: string,
  isEvaluations: boolean,
  evaluationPage: string | undefined,
  section: string | undefined,
  detailId: string,
) {
  if (isEvaluations && evaluationPage === "datasets") {
    return (
      <Link
        to="/$projectId/evaluations/datasets"
        params={{ projectId }}
        search={{
          tab: detailId === "observed" ? "observed" : "managed",
          page: 1,
        }}
      />
    );
  }

  if (isEvaluations) {
    return (
      <Link to="/$projectId/evaluations/runs" params={{ projectId }} search={savedFiltersSearch} />
    );
  }

  switch (section) {
    case "traces":
      return <Link to="/$projectId/traces" params={{ projectId }} search={savedFiltersSearch} />;
    case "runs":
      return <Link to="/$projectId/runs" params={{ projectId }} search={savedFiltersSearch} />;
    case "threads":
    case "sessions":
      return <Link to="/$projectId/threads" params={{ projectId }} search={savedFiltersSearch} />;
    case "alerts":
      return <Link to="/$projectId/alerts" params={{ projectId }} search={savedFiltersSearch} />;
    default:
      return <Link to="/$projectId/users" params={{ projectId }} search={savedFiltersSearch} />;
  }
}

function getDetailBreadcrumb(
  params: Record<string, unknown>,
  detailLabel: string | undefined,
): { text: string | undefined; fullId?: string } {
  if ("traceId" in params) {
    const fullId = String(params.traceId);
    return { text: shortId(fullId), fullId };
  }

  if ("runId" in params) {
    const fullId = String(params.runId);
    return { text: shortId(fullId), fullId };
  }

  if ("datasetId" in params) {
    const fullId = String(params.datasetId);
    return { text: shortId(fullId), fullId };
  }

  if ("datasetName" in params) return { text: String(params.datasetName) };

  if ("sessionId" in params) return { text: String(params.sessionId) };

  if ("userId" in params) return { text: String(params.userId) };

  if ("incidentId" in params) {
    const fullId = String(params.incidentId);
    return { text: shortId(fullId), fullId };
  }

  return { text: detailLabel };
}

export function AppHeader() {
  const { project } = useProject();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const params = useParams({ strict: false });
  const projectRoot = `/${project.id}`;
  const relativePath = pathname.slice(projectRoot.length).split("/").filter(Boolean);
  const routeSection = relativePath[0];
  const evaluationPage = relativePath[1];
  const isEvaluations = routeSection === "evaluations";
  const section = isEvaluations ? evaluationPage : routeSection;
  const sectionLabel = getSectionLabel(isEvaluations, evaluationPage, section);
  const detailId = relativePath[isEvaluations ? 2 : 1];
  const detailLabel = section === "traces" && detailId === "compare" ? "Compare traces" : detailId;
  const detailBreadcrumb = getDetailBreadcrumb(params, detailLabel);
  const detailPage = (
    <BreadcrumbPage className={detailId === "compare" ? "truncate" : "truncate font-mono text-xs"}>
      {detailBreadcrumb.text}
    </BreadcrumbPage>
  );
  return (
    <header className="sticky top-0 z-20 flex h-13 shrink-0 items-center gap-2 border-b border-border/70 bg-background/90 px-6 backdrop-blur-sm">
      <SidebarTrigger className="md:hidden" />
      <Breadcrumb className="min-w-0 flex-1">
        <BreadcrumbList className="flex-nowrap">
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbLink
              className="truncate font-medium"
              render={
                <Link
                  to="/$projectId"
                  params={{ projectId: project.id }}
                  search={savedFiltersSearch}
                />
              }
            >
              {project.name}
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          {detailId ? (
            <>
              <BreadcrumbItem>
                <BreadcrumbLink
                  render={renderSectionLink(
                    project.id,
                    isEvaluations,
                    evaluationPage,
                    section,
                    detailId,
                  )}
                >
                  {sectionLabel}
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem className="min-w-0">
                {detailBreadcrumb.fullId !== undefined &&
                detailBreadcrumb.fullId !== detailBreadcrumb.text ? (
                  <WithTooltip label={detailBreadcrumb.fullId}>{detailPage}</WithTooltip>
                ) : (
                  detailPage
                )}
              </BreadcrumbItem>
            </>
          ) : (
            <BreadcrumbItem>
              <BreadcrumbPage>{sectionLabel}</BreadcrumbPage>
            </BreadcrumbItem>
          )}
        </BreadcrumbList>
      </Breadcrumb>
    </header>
  );
}
