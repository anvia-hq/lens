import { Badge } from "@lens/ui/components/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@lens/ui/components/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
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
  ChevronDown,
  Database,
  FlaskConical as Flask,
  Target as Gauge,
  Home as House,
  LayersThree as Layers3,
  LayersTwo,
  ChatMessages as MessagesSquare,
  Cog as Settings,
  Sparkles,
  Terminal as TerminalSquare,
  Users,
} from "@mynaui/icons-react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useActiveAlertCount } from "../modules/observability/hooks/use-alerts";
import { useProject } from "../modules/projects/hooks/use-project";
import type { AuthenticatedUser } from "../types";
import { SidebarGithubPromo } from "./github-star-banner";
import { SidebarProjectSwitcher } from "./sidebar-project-switcher";
import { SidebarUserMenu } from "./sidebar-user-menu";

type ProjectNavItem = {
  to:
    | "/$projectId"
    | "/$projectId/insights"
    | "/$projectId/traces"
    | "/$projectId/runs"
    | "/$projectId/threads"
    | "/$projectId/users"
    | "/$projectId/alerts"
    | "/$projectId/evaluations/runs"
    | "/$projectId/evaluations/results"
    | "/$projectId/evaluations/compare"
    | "/$projectId/evaluations/gates"
    | "/$projectId/evaluations/datasets"
    | "/$projectId/prompts"
    | "/$projectId/connect"
    | "/$projectId/settings";
  path: string;
  label: string;
  icon: typeof House;
  badge?: number;
  badgeMuted?: boolean;
};

export function AppSidebar({ user }: { user: AuthenticatedUser }) {
  const { project } = useProject();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const projectRoot = `/${project.id}`;
  const alertCounts = useActiveAlertCount(project.id).data;
  const activeAlerts = alertCounts?.count ?? 0;
  const alertsAllAcknowledged = activeAlerts > 0 && (alertCounts?.openCount ?? activeAlerts) === 0;

  const observabilityLinks: ProjectNavItem[] = [
    { to: "/$projectId", path: projectRoot, label: "Overview", icon: House },
    {
      to: "/$projectId/insights",
      path: `${projectRoot}/insights`,
      label: "Insights",
      icon: Sparkles,
    },
    { to: "/$projectId/traces", path: `${projectRoot}/traces`, label: "Traces", icon: Activity },
    { to: "/$projectId/runs", path: `${projectRoot}/runs`, label: "Runs", icon: LayersTwo },
    {
      to: "/$projectId/threads",
      path: `${projectRoot}/threads`,
      label: "Threads",
      icon: MessagesSquare,
    },
    { to: "/$projectId/users", path: `${projectRoot}/users`, label: "Users", icon: Users },
    {
      to: "/$projectId/alerts",
      path: `${projectRoot}/alerts`,
      label: "Alerts",
      icon: Bell,
      badge: activeAlerts,
      badgeMuted: alertsAllAcknowledged,
    },
  ];

  const evaluationLinks: ProjectNavItem[] = [
    {
      to: "/$projectId/evaluations/runs",
      path: `${projectRoot}/evaluations/runs`,
      label: "Experiments",
      icon: Flask,
    },
    {
      to: "/$projectId/evaluations/results",
      path: `${projectRoot}/evaluations/results`,
      label: "Results",
      icon: ChartBar,
    },
    {
      to: "/$projectId/evaluations/compare",
      path: `${projectRoot}/evaluations/compare`,
      label: "Compare",
      icon: ArrowsLeftRight,
    },
    {
      to: "/$projectId/evaluations/gates",
      path: `${projectRoot}/evaluations/gates`,
      label: "Gates",
      icon: Gauge,
    },
    {
      to: "/$projectId/evaluations/datasets",
      path: `${projectRoot}/evaluations/datasets`,
      label: "Datasets",
      icon: Database,
    },
  ];

  const promptManagementLinks: ProjectNavItem[] = [
    {
      to: "/$projectId/prompts",
      path: `${projectRoot}/prompts`,
      label: "Prompts",
      icon: ChatText,
    },
  ];

  const footerUtilityLinks: ProjectNavItem[] = [
    {
      to: "/$projectId/connect",
      path: `${projectRoot}/connect`,
      label: "Connect",
      icon: TerminalSquare,
    },
    {
      to: "/$projectId/settings",
      path: `${projectRoot}/settings`,
      label: "Settings",
      icon: Settings,
    },
  ];

  const isActive = (path: string) =>
    path === projectRoot ? pathname === path : pathname.startsWith(path);

  const renderNavItems = (items: ProjectNavItem[]) => (
    <SidebarMenu className="gap-0">
      {items.map(({ to, path, label, icon: Icon, badge = 0, badgeMuted = false }) => (
        <SidebarMenuItem key={to}>
          <SidebarMenuButton
            className="h-9 rounded-lg px-2.5 text-[13.5px] data-active:bg-sidebar-active data-active:font-medium data-active:text-foreground"
            render={<Link to={to} params={{ projectId: project.id }} />}
            isActive={isActive(path)}
            tooltip={label}
          >
            <Icon className="size-4" />
            <span>{label}</span>
          </SidebarMenuButton>
          {badge > 0 ? (
            <SidebarMenuBadge className="right-2.5 p-0">
              <Badge
                size="sm"
                className={
                  badgeMuted
                    ? "rounded-md border-0 bg-secondary px-1.5 text-muted-foreground tabular-nums"
                    : "rounded-md border-0 bg-destructive px-1.5 text-destructive-foreground tabular-nums"
                }
              >
                {badge > 99 ? "99+" : badge}
                <span className="sr-only">
                  {badgeMuted ? " acknowledged alerts" : " open alerts"}
                </span>
              </Badge>
            </SidebarMenuBadge>
          ) : null}
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );

  return (
    <Sidebar
      className="h-svh min-h-0 shrink-0 border-r border-sidebar-border/70"
      collapsible="none"
    >
      <SidebarHeader className="gap-0 p-0">
        <SidebarProjectSwitcher mode="project" />
      </SidebarHeader>

      <SidebarContent className="gap-4 px-3 py-3">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="mb-1 h-6 px-2.5 text-xs font-medium text-muted-foreground">
            Observability
          </SidebarGroupLabel>
          <SidebarGroupContent>{renderNavItems(observabilityLinks)}</SidebarGroupContent>
        </SidebarGroup>

        <Collapsible defaultOpen className="group/evals">
          <SidebarGroup className="p-0">
            <CollapsibleTrigger className="mb-1 flex h-6 w-full cursor-pointer items-center justify-between rounded-md px-2.5 text-xs font-medium text-muted-foreground outline-hidden transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              <span>Evaluations</span>
              <ChevronDown className="size-3.5 transition-transform duration-150 group-data-[open]/evals:rotate-0 group-not-data-[open]/evals:-rotate-90" />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <SidebarGroupContent>{renderNavItems(evaluationLinks)}</SidebarGroupContent>
            </CollapsibleContent>
          </SidebarGroup>
        </Collapsible>

        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="mb-1 h-6 px-2.5 text-xs font-medium text-muted-foreground">
            Prompt Management
          </SidebarGroupLabel>
          <SidebarGroupContent>{renderNavItems(promptManagementLinks)}</SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="gap-2.5 px-3 pt-2 pb-3">
        <SidebarMenu className="gap-0">
          {footerUtilityLinks.map(({ to, path, label, icon: Icon }) => (
            <SidebarMenuItem key={to}>
              <SidebarMenuButton
                className="h-8 rounded-lg px-2.5 text-xs text-muted-foreground hover:text-foreground data-active:bg-sidebar-active data-active:font-medium data-active:text-foreground"
                render={<Link to={to} params={{ projectId: project.id }} />}
                isActive={isActive(path)}
                tooltip={label}
              >
                <Icon className="size-3.5" />
                <span>{label}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
          <SidebarMenuItem>
            <SidebarMenuButton
              className="h-8 rounded-lg px-2.5 text-xs text-muted-foreground hover:text-foreground"
              render={<Link to="/" />}
              tooltip="All projects"
            >
              <Layers3 className="size-3.5" />
              <span>All projects</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarGithubPromo />
        <SidebarUserMenu user={user} />
      </SidebarFooter>
    </Sidebar>
  );
}
