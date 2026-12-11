import { Avatar, AvatarFallback } from "@lens/ui/components/avatar";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { cn } from "@lens/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { savedFiltersSearch } from "../modules/observability/utils/saved-filters";
import { useProject } from "../modules/projects/hooks/use-project";
import { AnviaLensLogo } from "./anvia-lens-logo";

export function ProjectRail({ logoOnly = false }: { logoOnly?: boolean }) {
  const { project, projects } = useProject();

  return (
    <aside
      aria-label="Projects"
      className="flex h-svh w-12 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      <div className="flex shrink-0 justify-center p-1.5">
        <WithTooltip delay={0} label="Projects" side="right">
          <Link
            aria-label="Projects"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg outline-hidden transition-colors hover:bg-sidebar-hover focus-visible:bg-sidebar-active"
            to="/"
          >
            <AnviaLensLogo markClassName="text-primary" />
          </Link>
        </WithTooltip>
      </div>
      {logoOnly ? null : (
        <nav className="no-scrollbar flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto p-1.5 pt-0">
          {projects.map((item) => {
            const active = item.id === project.id;
            return (
              <WithTooltip delay={0} key={item.id} label={item.name} side="right">
                <Link
                  aria-current={active ? "page" : undefined}
                  aria-label={`Switch to ${item.name}`}
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg outline-hidden transition-colors hover:bg-sidebar-hover focus-visible:bg-sidebar-active"
                  to="/$projectId"
                  params={{ projectId: item.id }}
                  search={savedFiltersSearch}
                >
                  <Avatar className="size-6 rounded-md after:rounded-md">
                    <AvatarFallback
                      className={cn("rounded-md", active && "bg-primary text-primary-foreground")}
                    >
                      {item.name.slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </Link>
              </WithTooltip>
            );
          })}
        </nav>
      )}
    </aside>
  );
}
