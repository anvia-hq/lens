import type {
  MetricsRangePreset,
  ObservationKind,
  Page as PaginatedPage,
  RunListItem,
  RunSortField,
} from "@lens/contracts";
import { Badge } from "@lens/ui/components/badge";
import { Button, ButtonPrimitive } from "@lens/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@lens/ui/components/dropdown-menu";
import { Input } from "@lens/ui/components/input";
import { SelectField } from "@lens/ui/components/select";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@lens/ui/components/pagination";
import { cn } from "@lens/ui/lib/utils";
import { ChevronDown, LayersTwo, Search, Filter as SlidersHorizontal } from "@mynaui/icons-react";
import type { ReactNode } from "react";
import { ErrorAlert } from "../../../components/error-alert";
import {
  defaultRunColumns,
  type ResolvedRunsSearch,
  type RunsSearch,
  runColumnIds,
} from "../types";
import { runColumnLabels } from "./explorer-columns";
import { LoadingRows } from "./loading-rows";
import { ExplorerRangeEmptyState, RangeExpandedBar } from "./range-fallback-ui";
import { RunDataTable } from "./run-data-table";
import { formatNumber } from "../../../utils/format";
import { activePreset } from "../utils/custom-range";

type RunPreset = {
  id: string;
  label: string;
  observationKinds?: ObservationKind[];
  errorsOnly?: boolean;
};

const RUN_PRESETS: RunPreset[] = [
  { id: "all", label: "All Runs" },
  { id: "llm", label: "LLM Calls", observationKinds: ["generation"] },
  { id: "tools", label: "Tool Calls", observationKinds: ["tool"] },
  { id: "agents", label: "Agents", observationKinds: ["agent"] },
  { id: "retrievers", label: "Retrievers", observationKinds: ["retriever"] },
  { id: "errors", label: "Errors", errorsOnly: true },
];

function activePresetId(filters: ResolvedRunsSearch): string | null {
  const kinds = filters.observationKinds ?? [];
  const statuses = filters.statuses ?? [];

  if (statuses.length === 1 && statuses[0] === "error" && kinds.length === 0) return "errors";

  if (statuses.length === 0 && kinds.length === 0) return "all";

  if (statuses.length === 0 && kinds.length === 1) {
    const match = RUN_PRESETS.find(
      (preset) => preset.observationKinds?.length === 1 && preset.observationKinds[0] === kinds[0],
    );
    return match?.id ?? null;
  }

  return null;
}

export function RunExplorerTable(props: {
  filters: ResolvedRunsSearch;
  searchDraft: string;
  onSearchChange: (value: string) => void;
  data?: PaginatedPage<RunListItem>;
  loading: boolean;
  error: unknown;
  activeFilterCount: number;
  autoExpandedFrom?: MetricsRangePreset | null;
  lastEventAt?: string | null;
  onClearFilters?: () => void;
  onOpenMobileFilters: () => void;
  onChange: (changes: Partial<RunsSearch>, resetPage?: boolean) => void;
  activeSpanId?: string;
  onSelectRun: (run: RunListItem) => void;
  actions?: ReactNode;
}) {
  const currentPreset = activePresetId(props.filters);
  const sort = (field: RunSortField) =>
    props.onChange({
      sort: field,
      order: props.filters.sort === field && props.filters.order === "desc" ? "asc" : "desc",
    });

  return (
    <div className="flex h-full min-w-0 flex-col bg-background">
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b px-3 py-1.5">
        {RUN_PRESETS.map((preset) => {
          const active = currentPreset === preset.id;
          return (
            <ButtonPrimitive
              key={preset.id}
              type="button"
              aria-pressed={active}
              className={cn(
                "h-7 shrink-0 rounded-md px-2.5 text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
              onClick={() => {
                if (preset.errorsOnly) {
                  props.onChange({ observationKinds: [], statuses: ["error"] });
                } else {
                  props.onChange({
                    observationKinds: preset.observationKinds ?? [],
                    statuses: [],
                  });
                }
              }}
            >
              {preset.label}
            </ButtonPrimitive>
          );
        })}
      </div>
      <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2">
        <Button
          variant="outline"
          size="sm"
          className="md:hidden"
          onClick={props.onOpenMobileFilters}
        >
          <SlidersHorizontal /> Filters
          {props.activeFilterCount > 0 ? (
            <Badge variant="secondary">{props.activeFilterCount}</Badge>
          ) : null}
        </Button>
        <div className="relative h-8 min-w-52 flex-1">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-8 pl-8"
            aria-label="Search runs"
            placeholder="Search run name, model, span or trace ID"
            value={props.searchDraft}
            onChange={(event) => props.onSearchChange(event.target.value)}
          />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button className="h-8" variant="outline" size="sm" />}>
            Columns <ChevronDown />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-80 w-56 overflow-y-auto">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Visible columns</DropdownMenuLabel>
              {runColumnIds.map((column) => (
                <DropdownMenuCheckboxItem
                  key={column}
                  checked={props.filters.columns.includes(column)}
                  disabled={column === "name"}
                  onCheckedChange={(checked) =>
                    props.onChange(
                      {
                        columns: checked
                          ? runColumnIds.filter(
                              (item) => props.filters.columns.includes(item) || item === column,
                            )
                          : props.filters.columns.filter((item) => item !== column),
                      },
                      false,
                    )
                  }
                >
                  {runColumnLabels[column]}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => props.onChange({ columns: defaultRunColumns }, false)}>
              Reset columns
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {props.actions}
      </div>
      <RangeExpandedBar
        fromRange={props.autoExpandedFrom ?? null}
        activeRange={activePreset(props.filters)}
        lastEventAt={props.lastEventAt ?? null}
        onSwitchRange={(range) => props.onChange({ range })}
      />
      <div className="flex min-h-0 flex-1 flex-col">
        {(() => {
          if (props.error) {
            return (
              <div className="p-4">
                <ErrorAlert error={props.error} />
              </div>
            );
          }

          if (props.loading) return <LoadingRows />;

          if (props.data?.items.length) {
            return (
              <RunDataTable
                runs={props.data.items}
                visibleColumns={props.filters.columns}
                sort={props.filters.sort}
                order={props.filters.order}
                onSort={sort}
                activeSpanId={props.activeSpanId}
                onSelectRun={props.onSelectRun}
              />
            );
          }

          return (
            <ExplorerRangeEmptyState
              icon={<LayersTwo />}
              noun="runs"
              defaultTitle="No runs found"
              defaultText="Try another filter or send telemetry to this project."
              range={activePreset(props.filters)}
              hasActiveFilters={props.activeFilterCount > 0}
              lastEventAt={props.lastEventAt ?? null}
              onSelectRange={(range) => props.onChange({ range })}
              onClearFilters={props.onClearFilters}
            />
          );
        })()}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t px-3 py-2 text-base">
        <span className="text-muted-foreground">
          {props.data ? `${formatNumber(props.data.total)} runs` : "Loading runs"}
        </span>
        <div className="flex items-center gap-3">
          <SelectField
            aria-label="Rows per page"
            value={String(props.filters.pageSize)}
            onValueChange={(value) => props.onChange({ pageSize: Number(value) as 25 | 50 | 100 })}
            options={[
              { value: "25", label: "25 rows" },
              { value: "50", label: "50 rows" },
              { value: "100", label: "100 rows" },
            ]}
          />
          <span className="whitespace-nowrap">
            Page {props.filters.page} of {Math.max(1, props.data?.pageCount ?? 1)}
          </span>
          <Pagination className="w-auto">
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  href="#"
                  aria-disabled={props.filters.page <= 1}
                  className={cn(props.filters.page <= 1 && "pointer-events-none opacity-50")}
                  onClick={(event) => {
                    event.preventDefault();
                    props.onChange({ page: Math.max(1, props.filters.page - 1) }, false);
                  }}
                />
              </PaginationItem>
              <PaginationItem>
                <PaginationNext
                  href="#"
                  aria-disabled={props.filters.page >= (props.data?.pageCount ?? 0)}
                  className={cn(
                    props.filters.page >= (props.data?.pageCount ?? 0) &&
                      "pointer-events-none opacity-50",
                  )}
                  onClick={(event) => {
                    event.preventDefault();
                    props.onChange({ page: props.filters.page + 1 }, false);
                  }}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      </div>
    </div>
  );
}
