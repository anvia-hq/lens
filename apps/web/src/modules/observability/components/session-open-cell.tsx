import type { SessionSummary } from "@lens/contracts";
import { buttonVariants } from "@lens/ui/components/button";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { ChevronRight } from "@mynaui/icons-react";
import { Link } from "@tanstack/react-router";
import { useObservabilityProject } from "../hooks/use-observability-project";

export function SessionOpenCell({ session }: { session: SessionSummary }) {
  const { project } = useObservabilityProject();
  return (
    <WithTooltip description="Opens the full conversation for this thread" label="Open thread">
      <Link
        aria-label={`Open thread ${session.sessionId}`}
        className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        params={{ projectId: project.id, sessionId: session.sessionId }}
        to="/$projectId/threads/$sessionId"
      >
        <ChevronRight />
      </Link>
    </WithTooltip>
  );
}
