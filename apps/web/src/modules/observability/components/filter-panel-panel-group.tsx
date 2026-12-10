import { Badge } from "@lens/ui/components/badge";
import { Button } from "@lens/ui/components/button";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@lens/ui/components/resizable";
import { Sheet, SheetContent, SheetTitle } from "@lens/ui/components/sheet";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { Filter as SlidersHorizontal } from "@mynaui/icons-react";
import type { ReactNode } from "react";
import { usePanelLayout } from "../hooks/use-panel-layout";

/**
 * The filters-sidebar layout shared by Traces, Runs, Threads, Experiments and Results.
 *
 * Keeping one implementation means the collapsed rail, its tooltip, the persisted drag width and
 * the mobile sheet cannot drift apart across the five pages that use it.
 */
export function FilterPanelPanelGroup(props: {
  /** Storage suffix, e.g. `traces`; also used to build unique panel ids. */
  storageKey: string;
  activeFilterCount: number;
  filterPanelCollapsed: boolean;
  filterPanel: ReactNode;
  mobileFiltersOpen: boolean;
  mobileFiltersLabel: string;
  table: ReactNode;
  onFilterPanelCollapsedChange: (collapsed: boolean) => void;
  onMobileFiltersOpenChange: (open: boolean) => void;
}) {
  const filtersPanelId = `${props.storageKey}-filters`;
  const resultsPanelId = `${props.storageKey}-results`;
  const layout = usePanelLayout(`filter-panel-layout:${props.storageKey}`, [
    filtersPanelId,
    resultsPanelId,
  ]);
  return (
    <main className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
      <div className="hidden min-h-[620px] flex-1 overflow-hidden md:flex">
        <ResizablePanelGroup
          className="min-h-0 w-full overflow-hidden"
          orientation="horizontal"
          {...layout}
        >
          <ResizablePanel
            key={props.filterPanelCollapsed ? "collapsed" : "expanded"}
            defaultSize={props.filterPanelCollapsed ? "40px" : "280px"}
            disabled={props.filterPanelCollapsed}
            id={filtersPanelId}
            maxSize={props.filterPanelCollapsed ? "40px" : "420px"}
            minSize={props.filterPanelCollapsed ? "40px" : "200px"}
          >
            {props.filterPanelCollapsed ? (
              <div className="flex h-full flex-col items-center border-r bg-muted/20 py-2">
                <WithTooltip
                  align="start"
                  description="Opens the filter sidebar for this page."
                  label="Show filters"
                  side="right"
                >
                  <Button
                    aria-label="Show filters"
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => props.onFilterPanelCollapsedChange(false)}
                  >
                    <SlidersHorizontal />
                  </Button>
                </WithTooltip>
                {props.activeFilterCount > 0 ? (
                  <WithTooltip
                    align="start"
                    description="Filters are still applied while the panel is hidden."
                    label={`${props.activeFilterCount} active ${props.activeFilterCount === 1 ? "filter" : "filters"}`}
                    side="right"
                  >
                    <Badge className="mt-2 px-1.5" variant="secondary">
                      {props.activeFilterCount}
                    </Badge>
                  </WithTooltip>
                ) : null}
              </div>
            ) : (
              props.filterPanel
            )}
          </ResizablePanel>
          {props.filterPanelCollapsed ? null : <ResizableHandle withHandle />}
          <ResizablePanel id={resultsPanelId} minSize="50%">
            {props.table}
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
      <div className="overflow-hidden md:hidden">{props.table}</div>
      <Sheet open={props.mobileFiltersOpen} onOpenChange={props.onMobileFiltersOpenChange}>
        <SheetContent className="h-[85svh] gap-0 p-0" side="bottom">
          <SheetTitle className="sr-only">{props.mobileFiltersLabel}</SheetTitle>
          {props.filterPanel}
        </SheetContent>
      </Sheet>
    </main>
  );
}
