import { SidebarInset, SidebarProvider, SidebarTrigger } from "@lens/ui/components/sidebar";
import { Outlet, useRouterState } from "@tanstack/react-router";
import type { AuthenticatedUser } from "../types";
import { ModeToggle } from "./mode-toggle";
import { ProjectRail } from "./project-rail";
import { WorkspaceSidebar } from "./workspace-sidebar";

function getPageTitle(pathname: string): string {
  switch (pathname) {
    case "/members":
      return "Members";
    case "/cost-settings":
      return "Cost Settings";
    case "/system":
      return "System Health";
    case "/mcp":
      return "MCP Access";
    default:
      return "Projects";
  }
}

export function ProjectSelectorShell({ user }: { user: AuthenticatedUser }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const title = getPageTitle(pathname);
  return (
    <SidebarProvider className="h-svh min-h-0 overflow-hidden">
      <ProjectRail logoOnly />
      <WorkspaceSidebar user={user} />
      <SidebarInset className="h-svh min-h-0 overflow-y-auto">
        <header className="sticky top-0 z-20 flex h-11 shrink-0 items-center justify-between border-b bg-background px-4">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="md:hidden" />
            <span className="font-medium">{title}</span>
          </div>
          <ModeToggle standalone />
        </header>
        <Outlet />
      </SidebarInset>
    </SidebarProvider>
  );
}
