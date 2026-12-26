import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@lens/ui/components/sidebar";
import {
  Activity,
  Database,
  LayersThree as Layers3,
  Microchip as Robot,
  Users,
} from "@mynaui/icons-react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useProject } from "../modules/projects/hooks/use-project";
import type { AuthenticatedUser } from "../types";
import { SidebarGithubPromo } from "./github-star-banner";
import { SidebarProjectSwitcher } from "./sidebar-project-switcher";
import { SidebarUserMenu } from "./sidebar-user-menu";
import { hasManageAccess } from "../utils/access";

export function WorkspaceSidebar({ user }: { user: AuthenticatedUser }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { project } = useProject();
  const canManage = hasManageAccess(project.role);
  const links: Array<{
    to: "/" | "/members" | "/cost-settings" | "/mcp" | "/system";
    label: string;
    icon: typeof Layers3;
  }> = [
    { to: "/", label: "Projects", icon: Layers3 },
    { to: "/members", label: "Members", icon: Users },
    { to: "/cost-settings", label: "Cost Settings", icon: Database },
  ];

  if (canManage) {
    links.push(
      { to: "/mcp", label: "MCP Access", icon: Robot },
      { to: "/system", label: "System Health", icon: Activity },
    );
  }

  return (
    <Sidebar
      className="h-svh min-h-0 shrink-0 border-r border-sidebar-border/70"
      collapsible="none"
    >
      <SidebarHeader className="gap-0 p-0">
        <SidebarProjectSwitcher mode="workspace" />
      </SidebarHeader>
      <SidebarContent className="px-3 py-3">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="mb-1 h-6 px-2.5 text-xs font-medium text-muted-foreground">
            Workspace
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0">
              {links.map(({ to, label, icon: Icon }) => (
                <SidebarMenuItem key={to}>
                  <SidebarMenuButton
                    className="h-9 rounded-lg px-2.5 text-[13.5px] data-active:bg-sidebar-active data-active:font-medium data-active:text-foreground"
                    render={<Link to={to} />}
                    isActive={pathname === to}
                    tooltip={label}
                  >
                    <Icon className="size-4" />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="gap-2.5 px-3 pt-2 pb-3">
        <SidebarGithubPromo />
        <SidebarUserMenu user={user} />
      </SidebarFooter>
    </Sidebar>
  );
}
