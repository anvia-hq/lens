import { Avatar, AvatarFallback } from "@lens/ui/components/avatar";
import { Button } from "@lens/ui/components/button";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@lens/ui/components/sidebar";
import {
  Activity,
  ArrowLeftRight as ArrowsLeftRight,
  Bell,
  ChartColumn as ChartBar,
  MessageDots as ChatText,
  Database,
  FlaskConical as Flask,
  Target as Gauge,
  Home as House,
  LayersTwo,
  Logout as LogOut,
  ChatMessages as MessagesSquare,
  Cog as Settings,
  Terminal as TerminalSquare,
  Users,
} from "@mynaui/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { signOutAndClearCache } from "../lib/auth";
import { useActiveAlertCount } from "../modules/observability/hooks/use-alerts";
import { useProject } from "../modules/projects/hooks/use-project";
import type { AuthenticatedUser } from "../types";
import { SidebarGithubPromo } from "./github-star-banner";

export function AppSidebar({ user }: { user: AuthenticatedUser }) {
  const queryClient = useQueryClient();
  const { project } = useProject();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const projectRoot = `/${project.id}`;
  const activeAlerts = useActiveAlertCount(project.id).data?.count ?? 0;
  const observabilityLinks = [
    { to: "/$projectId" as const, path: projectRoot, label: "Overview", icon: House, badge: 0 },
    {
      to: "/$projectId/traces" as const,
      path: `${projectRoot}/traces`,
      label: "Traces",
      icon: Activity,
      badge: 0,
    },
    {
      to: "/$projectId/runs" as const,
      path: `${projectRoot}/runs`,
      label: "Runs",
      icon: LayersTwo,
      badge: 0,
    },
    {
      to: "/$projectId/threads" as const,
      path: `${projectRoot}/threads`,
      label: "Threads",
      icon: MessagesSquare,
      badge: 0,
    },
    {
      to: "/$projectId/users" as const,
      path: `${projectRoot}/users`,
      label: "Users",
      icon: Users,
      badge: 0,
    },
    {
      to: "/$projectId/alerts" as const,
      path: `${projectRoot}/alerts`,
      label: "Alerts",
      icon: Bell,
      badge: activeAlerts,
    },
  ];
  const evaluationLinks = [
    {
      to: "/$projectId/evaluations/runs" as const,
      path: `${projectRoot}/evaluations/runs`,
      label: "Experiments",
      icon: Flask,
      badge: 0,
    },
    {
      to: "/$projectId/evaluations/results" as const,
      path: `${projectRoot}/evaluations/results`,
      label: "Results",
      icon: ChartBar,
      badge: 0,
    },
    {
      to: "/$projectId/evaluations/compare" as const,
      path: `${projectRoot}/evaluations/compare`,
      label: "Compare",
      icon: ArrowsLeftRight,
      badge: 0,
    },
    {
      to: "/$projectId/evaluations/gates" as const,
      path: `${projectRoot}/evaluations/gates`,
      label: "Gates",
      icon: Gauge,
      badge: 0,
    },
    {
      to: "/$projectId/evaluations/datasets" as const,
      path: `${projectRoot}/evaluations/datasets`,
      label: "Datasets",
      icon: Database,
      badge: 0,
    },
  ];
  const promptManagementLinks = [
    {
      to: "/$projectId/prompts" as const,
      path: `${projectRoot}/prompts`,
      label: "Prompts",
      icon: ChatText,
      badge: 0,
    },
  ];
  const managementLinks = [
    {
      to: "/$projectId/connect" as const,
      path: `${projectRoot}/connect`,
      label: "Connect",
      icon: TerminalSquare,
      badge: 0,
    },
    {
      to: "/$projectId/settings" as const,
      path: `${projectRoot}/settings`,
      label: "Settings",
      icon: Settings,
      badge: 0,
    },
  ];
  const renderLinks = (
    links:
      | typeof observabilityLinks
      | typeof evaluationLinks
      | typeof promptManagementLinks
      | typeof managementLinks,
  ) => (
    <SidebarMenu className="gap-0.5">
      {links.map(({ to, path, label, icon: Icon, badge }) => {
        const active = path === projectRoot ? pathname === path : pathname.startsWith(path);
        return (
          <SidebarMenuItem key={to}>
            <SidebarMenuButton
              render={<Link to={to} params={{ projectId: project.id }} />}
              isActive={active}
              tooltip={label}
            >
              <Icon />
              <span>{label}</span>
            </SidebarMenuButton>
            {badge > 0 ? <SidebarMenuBadge>{badge > 99 ? "99+" : badge}</SidebarMenuBadge> : null}
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
  return (
    <Sidebar className="h-svh min-h-0 shrink-0 border-r border-sidebar-border" collapsible="none">
      <SidebarContent className="gap-2 p-1.5">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel>Observability</SidebarGroupLabel>
          <SidebarGroupContent>{renderLinks(observabilityLinks)}</SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="p-0">
          <SidebarGroupLabel>Evaluations</SidebarGroupLabel>
          <SidebarGroupContent>{renderLinks(evaluationLinks)}</SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="p-0">
          <SidebarGroupLabel>Prompt Management</SidebarGroupLabel>
          <SidebarGroupContent>{renderLinks(promptManagementLinks)}</SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="p-0">
          <SidebarGroupLabel>Management</SidebarGroupLabel>
          <SidebarGroupContent>{renderLinks(managementLinks)}</SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarGithubPromo />
        <div className="flex items-center gap-2 p-1">
          <Avatar className="size-6">
            <AvatarFallback>{user.name.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="grid min-w-0 flex-1 group-data-collapsible-icon:hidden">
            <span className="truncate text-base font-medium">{user.name}</span>
            <span className="truncate text-xs text-muted-foreground">{user.email}</span>
          </div>
          <WithTooltip
            description="Also clears this browser's saved filters and view preferences."
            label="Sign out"
            side="top"
          >
            <Button
              className="group-data-collapsible-icon:hidden"
              variant="ghost"
              size="icon-sm"
              aria-label="Sign out"
              onClick={() => void signOutAndClearCache(queryClient)}
            >
              <LogOut />
            </Button>
          </WithTooltip>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
