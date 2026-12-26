import type {
  EvaluationRunSortField,
  EvaluationRunSummary,
  MetricsRangePreset,
  Page,
} from "@lens/contracts";
import { Badge } from "@lens/ui/components/badge";
import { Button } from "@lens/ui/components/button";
import { Checkbox } from "@lens/ui/components/checkbox";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lens/ui/components/table";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { cn } from "@lens/ui/lib/utils";
import {
  ArrowDown,
  ArrowLeftRight as ArrowsLeftRight,
  ArrowUp,
  ArrowUpDown,
  ChartLine,
  ChevronDown,
  FlaskConical as Flask,
  Search,
  Filter as SlidersHorizontal,
  Trash,
} from "@mynaui/icons-react";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { ErrorAlert } from "../../../components/error-alert";
import type { EvaluationRunsState } from "../hooks/use-evaluation-runs";
import { assignComparisonRuns } from "../hooks/use-evaluation-runs";
import {
  defaultEvaluationRunColumns,
  type EvaluationRunColumnId,
  type EvaluationRunsSearch,
  evaluationRunColumnIds,
  type ResolvedEvaluationRunsSearch,
} from "../types";
import { DataDeletionDialog } from "./data-deletion-dialog";
import { EvaluationExplorerLayout } from "./evaluation-explorer-layout";
import { EvaluationRunFilterPanel } from "./evaluation-filter-panel";
import { EvaluationOverviewDrawer } from "./evaluation-overview-drawer";
import { EvaluationRunStatusBadge } from "./evaluation-run-status-badge";
import { LiveBadge } from "./live-badge";
import { LoadingRows } from "./loading-rows";
import { ExplorerRangeEmptyState, RangeExpandedBar } from "./range-fallback-ui";
import { TableTimestamp } from "./table-timestamp";
import { SortHeaderButton } from "./sort-header-button";
import { formatDuration, formatNumber, shortId } from "../../../utils/format";
import { hasManageAccess } from "../../../utils/access";
import { TimeRangeSelector } from "./time-range-selector";
import { activePreset } from "../utils/custom-range";

const columnLabels: Record<EvaluationRunColumnId, string> = {
  startedAt: "Started",
  suite: "Suite",
  status: "Status",
  release: "Release",
  evaluatedCases: "Cases",
  passRate: "Pass rate",
  durationMs: "Duration",
  environment: "Environment",
  dataset: "Dataset",
  results: "Results",
  p95LatencyMs: "P95 trace duration",
  averageTotalTokens: "Avg tokens",
  traceCoverage: "Trace coverage",
  runId: "Run ID",
};

const columnTooltips: Partial<Record<EvaluationRunColumnId, string>> = {
  p95LatencyMs: "95th percentile — 95% of linked traces finished faster than this.",
  traceCoverage: "Share of evaluated cases linked to an ingested trace.",
};

const sortFields: Partial<Record<EvaluationRunColumnId, EvaluationRunSortField>> = {
  startedAt: "startedAt",
  suite: "suiteName",
  status: "status",
  release: "release",
  evaluatedCases: "evaluatedCases",
  passRate: "passRate",
  durationMs: "durationMs",
  environment: "environment",
  results: "results",
  p95LatencyMs: "p95LatencyMs",
  averageTotalTokens: "averageTotalTokens",
  traceCoverage: "traceCoverage",
};

export function EvaluationRunsView({ state }: { state: EvaluationRunsState }) {
  const [deleting, setDeleting] = useState<string[]>([]);
  const data = state.runs.data
    ? {
        ...state.runs.data,
        items: state.runs.data.items.filter((run) => !state.deletions.pendingIds.has(run.id)),
      }
    : undefined;
  const filterPanel = (
    <EvaluationRunFilterPanel
      filters={state.filters}
      facets={state.facets.data}
      loading={state.facets.isLoading}
      error={state.facets.error}
      activeCount={state.activeFilterCount}
      onChange={state.setFilters}
      onClear={state.clearFilters}
      onCollapse={() => state.setFilterPanelCollapsed(true)}
    />
  );
  const table = (
    <EvaluationRunExplorerTable
      activeFilterCount={state.activeFilterCount}
      autoExpandedFrom={state.autoExpandedFrom}
      data={data}
      error={state.runs.error}
      filters={state.filters}
      lastEventAt={state.lastEventAt}
      loading={state.runs.isLoading}
      searchDraft={state.searchDraft}
      selectedRuns={state.selectedRuns}
      onChange={state.setFilters}
      onClearFilters={state.clearFilters}
      onClearSelection={state.clearRunSelection}
      onCompare={state.compareSelectedRuns}
      onOpenMobileFilters={() => state.setMobileFiltersOpen(true)}
      onOpenOverview={() => state.setOverviewOpen(true)}
      onSearchChange={state.setSearchDraft}
      onSelectionChange={state.toggleRunSelection}
      onVisibleSelectionChange={state.toggleVisibleRunSelection}
      canManage={hasManageAccess(state.project.role)}
      onDelete={setDeleting}
      actions={
        <>
          <TimeRangeSelector
            value={state.filters}
            onChange={(changes) => state.setFilters(changes)}
          />
          <LiveBadge interval={state.refreshInterval} onIntervalChange={state.setRefreshInterval} />
        </>
      }
    />
  );
  return (
    <>
      <EvaluationExplorerLayout
        activeFilterCount={state.activeFilterCount}
        filterPanel={filterPanel}
        filterPanelCollapsed={state.filterPanelCollapsed}
        mobileFiltersOpen={state.mobileFiltersOpen}
        storageKey="evaluation-runs"
        table={table}
        onFilterPanelCollapsedChange={state.setFilterPanelCollapsed}
        onMobileFiltersOpenChange={state.setMobileFiltersOpen}
      />
      <EvaluationOverviewDrawer
        open={state.overviewOpen}
        overview={state.overview}
        onOpenChange={state.setOverviewOpen}
      />
      <DataDeletionDialog
        entityType="evaluation_run"
        ids={deleting}
        pending={state.deletions.create.isPending}
        onOpenChange={(open) => !open && setDeleting([])}
        onConfirm={() =>
          state.deletions.create.mutate(deleting, {
            onSuccess: () => {
              state.clearRunSelection();
              setDeleting([]);
            },
          })
        }
      />
    </>
  );
}

function EvaluationRunExplorerTable(props: {
  filters: ResolvedEvaluationRunsSearch;
  searchDraft: string;
  data?: Page<EvaluationRunSummary>;
  loading: boolean;
  error: unknown;
  activeFilterCount: number;
  autoExpandedFrom?: MetricsRangePreset | null;
  lastEventAt?: string | null;
  selectedRuns: EvaluationRunSummary[];
  actions?: ReactNode;
  onClearFilters?: () => void;
  onOpenMobileFilters: () => void;
  onOpenOverview: () => void;
  onSearchChange: (value: string) => void;
  onChange: (changes: Partial<EvaluationRunsSearch>, resetPage?: boolean) => void;
  onClearSelection: () => void;
  onCompare: () => void;
  onSelectionChange: (run: EvaluationRunSummary, selected: boolean) => void;
  onVisibleSelectionChange: (runs: EvaluationRunSummary[], selected: boolean) => void;
  onDelete: (ids: string[]) => void;
  canManage: boolean;
}) {
  const sort = (field: EvaluationRunSortField) =>
    props.onChange({
      sort: field,
      order: props.filters.sort === field && props.filters.order === "desc" ? "asc" : "desc",
    });
  const overviewDisabled = activePreset(props.filters) === null;
  const overviewButton = (
    <Button variant="outline" size="sm" disabled={overviewDisabled} onClick={props.onOpenOverview}>
      <ChartLine /> Overview
    </Button>
  );
  const compareDisabled = assignComparisonRuns(props.selectedRuns) === undefined;
  const compareButton = (
    <Button variant="outline" size="sm" disabled={compareDisabled} onClick={props.onCompare}>
      <ArrowsLeftRight /> Compare ({props.selectedRuns.length})
    </Button>
  );
  return (
    <div className="flex h-full min-w-0 flex-col bg-background">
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
            aria-label="Search evaluation runs"
            placeholder="Search run ID, suite, or release"
            value={props.searchDraft}
            onChange={(event) => props.onSearchChange(event.target.value)}
          />
        </div>
        {overviewDisabled ? (
          <WithTooltip label="Overview is available for 24h, 7d, and 30d" side="bottom">
            <span className="inline-flex">{overviewButton}</span>
          </WithTooltip>
        ) : (
          overviewButton
        )}
        {compareDisabled ? (
          <WithTooltip label="Select 2 runs from the same suite and environment to compare">
            <span className="inline-flex">{compareButton}</span>
          </WithTooltip>
        ) : (
          compareButton
        )}
        {props.canManage && props.selectedRuns.length > 0 ? (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => props.onDelete(props.selectedRuns.map((run) => run.id))}
          >
            <Trash /> Delete ({props.selectedRuns.length})
          </Button>
        ) : null}
        {props.selectedRuns.length > 0 ? (
          <Button variant="ghost" size="sm" onClick={props.onClearSelection}>
            Clear
          </Button>
        ) : null}
        <ColumnMenu filters={props.filters} onChange={props.onChange} />
        {props.actions}
      </div>
      <RangeExpandedBar
        fromRange={props.autoExpandedFrom ?? null}
        activeRange={activePreset(props.filters)}
        lastEventAt={props.lastEventAt ?? null}
        onSwitchRange={(range) => props.onChange({ range })}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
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
              <Table className="w-full">
                <TableHeader className="sticky top-0 z-10 bg-background">
                  <TableRow>
                    <TableHead className="w-10 pl-4">
                      <WithTooltip
                        align="start"
                        description="Select 2 runs from the same suite to compare; bulk delete accepts up to 100."
                        label="Select all visible runs"
                        side="bottom"
                      >
                        <Checkbox
                          aria-label="Select all visible evaluation runs"
                          checked={
                            props.data.items.length > 0 &&
                            props.data.items.every((run) =>
                              props.selectedRuns.some((selected) => selected.id === run.id),
                            )
                          }
                          onCheckedChange={(checked) =>
                            props.onVisibleSelectionChange(
                              props.data?.items ?? [],
                              checked === true,
                            )
                          }
                        />
                      </WithTooltip>
                    </TableHead>
                    {props.filters.columns.map((column) => {
                      const field = sortFields[column];
                      const tooltip = columnTooltips[column];
                      return (
                        <TableHead
                          key={column}
                          aria-sort={ariaSortValue(
                            props.filters.sort === field,
                            props.filters.order,
                          )}
                        >
                          {renderColumnHeader({
                            active: props.filters.sort === field,
                            field,
                            label: columnLabels[column],
                            onSort: sort,
                            order: props.filters.order,
                            tooltip,
                          })}
                        </TableHead>
                      );
                    })}
                    {props.canManage ? <TableHead className="w-10" /> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {props.data.items.map((run) => (
                    <RunRow
                      key={run.id}
                      run={run}
                      columns={props.filters.columns}
                      selectedRuns={props.selectedRuns}
                      onSelectionChange={props.onSelectionChange}
                      onDelete={props.canManage ? () => props.onDelete([run.id]) : undefined}
                    />
                  ))}
                </TableBody>
              </Table>
            );
          }

          return (
            <ExplorerRangeEmptyState
              icon={<Flask />}
              noun="evaluation runs"
              defaultTitle="No evaluation runs"
              defaultText="Try another filter or execute runEvalSuite()."
              range={activePreset(props.filters)}
              hasActiveFilters={props.activeFilterCount > 0}
              lastEventAt={props.lastEventAt ?? null}
              onSelectRange={(range) => props.onChange({ range })}
              onClearFilters={props.onClearFilters}
            />
          );
        })()}
      </div>
      <ExplorerPagination
        noun="runs"
        data={props.data}
        page={props.filters.page}
        pageSize={props.filters.pageSize}
        onChange={props.onChange}
      />
    </div>
  );
}

function sortIconForColumn(active: boolean, order: "asc" | "desc") {
  if (!active) return ArrowUpDown;

  return order === "asc" ? ArrowUp : ArrowDown;
}

function renderColumnHeader(props: {
  label: string;
  field?: EvaluationRunSortField;
  active: boolean;
  order: "asc" | "desc";
  tooltip?: string;
  onSort: (field: EvaluationRunSortField) => void;
}) {
  if (props.field && props.tooltip) {
    const Icon = sortIconForColumn(props.active, props.order);
    const next = props.active && props.order === "asc" ? "descending" : "ascending";
    return (
      <WithTooltip description={`Click to sort ${next}.`} label={props.tooltip}>
        <Button
          aria-label={`Sort by ${props.label}${props.active ? `, currently ${props.order}` : ""}`}
          className={cn("group/sort -ml-3", props.active && "text-foreground")}
          size="sm"
          variant="ghost"
          onClick={() => props.onSort(props.field as EvaluationRunSortField)}
        >
          {props.label}
          <Icon
            aria-hidden
            className={cn(
              !props.active &&
                "text-muted-foreground opacity-40 transition-opacity group-hover/sort:opacity-100",
            )}
          />
        </Button>
      </WithTooltip>
    );
  }

  if (props.field) {
    const field = props.field;
    return (
      <SortHeaderButton
        label={props.label}
        active={props.active}
        order={props.order}
        onClick={() => props.onSort(field)}
      />
    );
  }

  if (props.tooltip) {
    return (
      <WithTooltip label={props.tooltip}>
        <span>{props.label}</span>
      </WithTooltip>
    );
  }

  return props.label;
}

function ariaSortValue(active: boolean, order: "asc" | "desc") {
  if (!active) return undefined;

  return order === "asc" ? "ascending" : "descending";
}

function RunRow(props: {
  run: EvaluationRunSummary;
  columns: EvaluationRunColumnId[];
  selectedRuns: EvaluationRunSummary[];
  onSelectionChange: (run: EvaluationRunSummary, selected: boolean) => void;
  onDelete?: () => void;
}) {
  const run = props.run;
  const selected = props.selectedRuns.some((item) => item.id === run.id);
  const disabled = !selected && props.selectedRuns.length >= 100;
  return (
    <TableRow>
      <TableCell className="pl-4">
        <Checkbox
          aria-label={`Select ${run.suiteName} run ${shortId(run.id)}`}
          checked={selected}
          disabled={disabled}
          onCheckedChange={(checked) => props.onSelectionChange(run, checked)}
        />
      </TableCell>
      {props.columns.map((column) => (
        <TableCell key={column}>{runCell(run, column)}</TableCell>
      ))}
      {props.onDelete ? (
        <TableCell className="w-10">
          <WithTooltip label="Delete evaluation run">
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Delete run ${run.id}`}
              onClick={props.onDelete}
            >
              <Trash />
            </Button>
          </WithTooltip>
        </TableCell>
      ) : null}
    </TableRow>
  );
}

function runCell(run: EvaluationRunSummary, column: EvaluationRunColumnId): ReactNode {
  if (column === "startedAt") return <TableTimestamp value={run.startedAt} />;

  if (column === "runId") {
    return (
      <Link
        className="whitespace-nowrap font-mono text-primary hover:underline"
        to="/$projectId/evaluations/runs/$runId"
        params={{ projectId: run.projectId, runId: run.id }}
      >
        {run.id}
      </Link>
    );
  }

  if (column === "suite") {
    return (
      <Link
        className="font-medium text-primary hover:underline"
        to="/$projectId/evaluations/runs/$runId"
        params={{ projectId: run.projectId, runId: run.id }}
      >
        {run.suiteName}
      </Link>
    );
  }

  if (column === "status") return <EvaluationRunStatusBadge status={run.status} />;

  if (column === "release") return run.release ?? "Unreleased";

  if (column === "evaluatedCases") return formatNumber(run.evaluatedCases);

  if (column === "passRate") return run.results > 0 ? `${(run.passRate * 100).toFixed(1)}%` : "—";

  if (column === "durationMs")
    return run.durationMs === null ? "—" : formatDuration(run.durationMs);

  if (column === "environment") return run.environment;

  if (column === "dataset")
    return run.datasetName
      ? `${run.datasetName}${run.datasetVersion ? `@${run.datasetVersion}` : ""}`
      : "—";

  if (column === "results") return formatNumber(run.results);

  if (column === "p95LatencyMs")
    return run.p95LatencyMs === null ? "—" : formatDuration(run.p95LatencyMs);

  if (column === "averageTotalTokens")
    return run.averageTotalTokens === null ? "—" : formatNumber(run.averageTotalTokens);

  if (column === "traceCoverage") return `${(run.traceCoverage * 100).toFixed(1)}%`;

  return null;
}

function ColumnMenu(props: {
  filters: ResolvedEvaluationRunsSearch;
  onChange: (changes: Partial<EvaluationRunsSearch>, resetPage?: boolean) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button className="h-8" variant="outline" size="sm" />}>
        Columns <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 w-56 overflow-y-auto">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Visible columns</DropdownMenuLabel>
          {evaluationRunColumnIds.map((column) => (
            <DropdownMenuCheckboxItem
              key={column}
              checked={props.filters.columns.includes(column)}
              disabled={column === "suite"}
              onCheckedChange={(checked) =>
                props.onChange(
                  {
                    columns: checked
                      ? evaluationRunColumnIds.filter(
                          (item) => props.filters.columns.includes(item) || item === column,
                        )
                      : props.filters.columns.filter((item) => item !== column),
                  },
                  false,
                )
              }
            >
              {columnLabels[column]}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => props.onChange({ columns: defaultEvaluationRunColumns }, false)}
        >
          Reset columns
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ExplorerPagination(props: {
  noun: string;
  data?: Page<unknown>;
  page: number;
  pageSize: 25 | 50 | 100;
  onChange: (changes: Partial<EvaluationRunsSearch>, resetPage?: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-3 py-2 text-base">
      <span className="text-muted-foreground">
        {props.data ? `${formatNumber(props.data.total)} ${props.noun}` : `Loading ${props.noun}`}
      </span>
      <div className="flex items-center gap-3">
        <SelectField
          aria-label="Rows per page"
          value={String(props.pageSize)}
          onValueChange={(value) => props.onChange({ pageSize: Number(value) as 25 | 50 | 100 })}
          options={[
            { value: "25", label: "25 rows" },
            { value: "50", label: "50 rows" },
            { value: "100", label: "100 rows" },
          ]}
        />
        <span className="whitespace-nowrap">
          Page {props.page} of {Math.max(1, props.data?.pageCount ?? 1)}
        </span>
        <Pagination className="w-auto">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                href="#"
                aria-disabled={props.page <= 1}
                className={cn(props.page <= 1 && "pointer-events-none opacity-50")}
                onClick={(event) => {
                  event.preventDefault();
                  props.onChange({ page: Math.max(1, props.page - 1) }, false);
                }}
              />
            </PaginationItem>
            <PaginationItem>
              <PaginationNext
                href="#"
                aria-disabled={props.page >= (props.data?.pageCount ?? 0)}
                className={cn(
                  props.page >= (props.data?.pageCount ?? 0) && "pointer-events-none opacity-50",
                )}
                onClick={(event) => {
                  event.preventDefault();
                  props.onChange({ page: props.page + 1 }, false);
                }}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>
    </div>
  );
}
