import type { TraceSummary } from "@lens/contracts";
import { buttonVariants } from "@lens/ui/components/button";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { ChevronRight } from "@mynaui/icons-react";
import { Link } from "@tanstack/react-router";
import { useObservabilityProject } from "../hooks/use-observability-project";

export function TraceOpenCell({ trace }: { trace: TraceSummary }) {
  const { project } = useObservabilityProject();
  return (
    <WithTooltip description="Opens the full trace and its span inspector" label="Open trace">
      <Link
        aria-label={`Open ${trace.name}`}
        className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        params={{ projectId: project.id, traceId: trace.traceId }}
        to="/$projectId/traces/$traceId"
      >
        <ChevronRight />
      </Link>
    </WithTooltip>
  );
}
