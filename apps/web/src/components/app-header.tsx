import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@lens/ui/components/breadcrumb";
import { SidebarTrigger } from "@lens/ui/components/sidebar";
import { Link, useParams, useRouterState } from "@tanstack/react-router";
import { savedFiltersSearch } from "../modules/observability/utils/saved-filters";
import { useProject } from "../modules/projects/hooks/use-project";
import { shortId } from "../utils/format";
import { ModeToggle } from "./mode-toggle";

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

function getDetailBreadcrumbText(
  params: Record<string, unknown>,
  detailLabel: string | undefined,
): string | undefined {
  if ("traceId" in params) return shortId(String(params.traceId));

  if ("runId" in params) return shortId(String(params.runId));

  if ("datasetId" in params) return shortId(String(params.datasetId));

  if ("datasetName" in params) return String(params.datasetName);

  if ("sessionId" in params) return String(params.sessionId);

  if ("userId" in params) return String(params.userId);

  if ("incidentId" in params) return shortId(String(params.incidentId));

  return detailLabel;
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
  return (
    <header className="sticky top-0 z-20 flex h-11 shrink-0 items-center gap-2 border-b bg-background px-3">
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
                <BreadcrumbPage
                  className={detailId === "compare" ? "truncate" : "truncate font-mono text-xs"}
                >
                  {getDetailBreadcrumbText(params, detailLabel)}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </>
          ) : (
            <BreadcrumbItem>
              <BreadcrumbPage>{sectionLabel}</BreadcrumbPage>
            </BreadcrumbItem>
          )}
        </BreadcrumbList>
      </Breadcrumb>
      <ModeToggle standalone />
    </header>
  );
}
