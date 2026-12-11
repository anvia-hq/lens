import { SidebarInset, SidebarProvider } from "@lens/ui/components/sidebar";
import { Activity, Danger as AlertCircle } from "@mynaui/icons-react";
import { Outlet, useRouterState } from "@tanstack/react-router";
import { useMemo } from "react";
import { ProjectSetup } from "../modules/projects/components/project-setup";
import { ProjectContext } from "../modules/projects/hooks/use-project";
import { useProjects } from "../modules/projects/hooks/use-projects";
import type { AuthenticatedUser } from "../types";
import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";
import { FullPageMessage } from "./full-page-message";
import { ProjectRail } from "./project-rail";
import { ProjectSelectorShell } from "./project-selector-shell";

export function AuthenticatedApp({ user }: { user: AuthenticatedUser }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isWorkspaceRoute =
    pathname === "/" ||
    pathname === "/members" ||
    pathname === "/cost-settings" ||
    pathname === "/system" ||
    pathname === "/mcp";
  const { project, projects, projectsQuery } = useProjects();

  const contextValue = useMemo(
    () => (project === undefined ? undefined : { project, projects }),
    [project, projects],
  );

  if (projectsQuery.isLoading)
    return <FullPageMessage icon={<Activity />} text="Loading projects" />;

  if (projectsQuery.isError)
    return (
      <FullPageMessage icon={<AlertCircle />} text="Could not load your Anvia Lens projects" />
    );

  if (contextValue === undefined) {
    return projects.length === 0 ? (
      <ProjectSetup />
    ) : (
      <FullPageMessage icon={<AlertCircle />} text="Project not found or access was removed" />
    );
  }

  return (
    <ProjectContext.Provider value={contextValue}>
      {isWorkspaceRoute ? (
        <ProjectSelectorShell user={user} />
      ) : (
        <SidebarProvider className="h-svh min-h-0 overflow-hidden">
          <ProjectRail />
          <AppSidebar user={user} />
          <SidebarInset className="h-svh min-h-0 min-w-0 overflow-x-hidden overflow-y-auto">
            <AppHeader />
            <Outlet />
          </SidebarInset>
        </SidebarProvider>
      )}
    </ProjectContext.Provider>
  );
}
