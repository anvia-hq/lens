import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@lens/ui/components/dropdown-menu";
import { cn } from "@lens/ui/lib/utils";
import { Check, ChevronDown, ChevronUp, LayersThree as Layers3 } from "@mynaui/icons-react";
import { Link } from "@tanstack/react-router";
import { useContext } from "react";
import { ThemeContext } from "../hooks/use-theme";
import { savedFiltersSearch } from "../modules/observability/utils/saved-filters";
import { useProject } from "../modules/projects/hooks/use-project";
import { AnviaWordmark } from "./anvia-wordmark";
import { ModeToggle } from "./mode-toggle";

function SwitcherChevrons() {
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 flex-col items-center justify-center text-muted-foreground"
    >
      <ChevronUp className="-mb-1 size-3" />
      <ChevronDown className="-mt-1 size-3" />
    </span>
  );
}

export function SidebarProjectSwitcher({ mode = "project" }: { mode?: "project" | "workspace" }) {
  const { project, projects } = useProject();
  const hasTheme = useContext(ThemeContext) !== null;
  const isWorkspace = mode === "workspace";

  return (
    <div className="flex flex-col gap-3 px-3 pt-4 pb-1">
      <div className="flex items-center justify-between gap-2 pl-2 pr-0.5">
        <Link
          to="/"
          aria-label="Anvia Lens"
          className="inline-flex w-fit items-center gap-2 rounded-md py-0.5 outline-hidden transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <AnviaWordmark className="h-3.5" />
          <span className="inline-flex items-center rounded border border-border bg-background/60 px-1.5 py-0.5 font-logo text-[10px] leading-none font-medium text-muted-foreground">
            Lens
          </span>
        </Link>
        {hasTheme ? <ModeToggle standalone /> : null}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Select project"
          className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-border/80 bg-background/70 px-2.5 text-left transition-colors outline-hidden hover:border-border-strong hover:bg-sidebar-active/60 focus-visible:ring-2 focus-visible:ring-ring"
        >
          {isWorkspace ? (
            <Layers3 className="size-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-viz-indigo" />
          )}
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
            {isWorkspace ? "All projects" : project.name}
          </span>
          <SwitcherChevrons />
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="start"
          sideOffset={6}
          className="w-(--anchor-width) min-w-56 rounded-xl border border-border bg-popover p-1.5 shadow-xl ring-0"
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel className="flex items-center justify-between px-2 py-1.5 text-[11px] font-medium text-muted-foreground">
              <span>Projects</span>
              <span className="font-logo tabular-nums">{projects.length}</span>
            </DropdownMenuLabel>
            <div className="grid gap-0">
              {projects.map((item) => {
                const active = !isWorkspace && item.id === project.id;
                return (
                  <DropdownMenuItem
                    key={item.id}
                    className={cn(
                      "gap-2.5 rounded-lg px-2 py-1.5 text-[13px]",
                      active ? "bg-accent text-foreground" : "text-foreground/85",
                    )}
                    render={
                      <Link
                        aria-current={active ? "page" : undefined}
                        to="/$projectId"
                        params={{ projectId: item.id }}
                        search={savedFiltersSearch}
                      />
                    }
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        active ? "bg-viz-indigo" : "bg-border-strong",
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    {active ? <Check className="size-3.5 shrink-0 text-foreground" /> : null}
                  </DropdownMenuItem>
                );
              })}
            </div>
          </DropdownMenuGroup>

          <DropdownMenuSeparator className="my-1.5" />

          <DropdownMenuItem
            className="gap-2 rounded-lg px-2 py-1.5 text-[13px] text-muted-foreground focus:text-foreground"
            render={<Link to="/" />}
          >
            <Layers3 className="size-3.5" />
            <span>All projects</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
