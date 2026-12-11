import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@lens/ui/components/breadcrumb";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@lens/ui/components/sidebar";
import { Outlet, useRouterState } from "@tanstack/react-router";
import type { AuthenticatedUser } from "../types";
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
      <WorkspaceSidebar user={user} />
      <SidebarInset className="h-svh min-h-0 overflow-y-auto">
        <header className="sticky top-0 z-20 flex h-13 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-background/90 px-6 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <SidebarTrigger className="md:hidden" />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <span className="text-muted-foreground">Workspace</span>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{title}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
        </header>
        <Outlet />
      </SidebarInset>
    </SidebarProvider>
  );
}
