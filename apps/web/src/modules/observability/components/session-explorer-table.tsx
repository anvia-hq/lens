import type {
  MetricsRangePreset,
  Page as PaginatedPage,
  SessionSortField,
  SessionSummary,
} from "@lens/contracts";
import { Badge } from "@lens/ui/components/badge";
import { Button } from "@lens/ui/components/button";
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
import {
  ChevronDown,
  ChatMessages as MessagesSquare,
  Search,
  Filter as SlidersHorizontal,
  Trash,
} from "@mynaui/icons-react";
import type { ReactNode } from "react";
import { ErrorAlert } from "../../../components/error-alert";
import {
  defaultSessionColumns,
  type ResolvedSessionsSearch,
  type SessionsSearch,
  sessionColumnIds,
} from "../types";
import { sessionColumnLabels } from "./explorer-columns";
import { LoadingRows } from "./loading-rows";
import { ExplorerRangeEmptyState, RangeExpandedBar } from "./range-fallback-ui";
import { SessionDataTable } from "./session-data-table";
import { formatNumber } from "../../../utils/format";
import { activePreset } from "../utils/custom-range";

export function SessionExplorerTable(props: {
  filters: ResolvedSessionsSearch;
  searchDraft: string;
  onSearchChange: (value: string) => void;
  data?: PaginatedPage<SessionSummary>;
  loading: boolean;
  error: unknown;
  activeFilterCount: number;
  autoExpandedFrom?: MetricsRangePreset | null;
  lastEventAt?: string | null;
  onClearFilters?: () => void;
  onOpenMobileFilters: () => void;
  onChange: (changes: Partial<SessionsSearch>, resetPage?: boolean) => void;
  actions?: ReactNode;
  selectedSessionIds?: string[];
  onSelectionChange?: (sessionId: string, selected: boolean) => void;
  onVisibleSelectionChange?: (sessionIds: string[], selected: boolean) => void;
  onDelete?: (ids: string[]) => void;
  canManage?: boolean;
}) {
  const sort = (field: SessionSortField) =>
    props.onChange({
      sort: field,
      order: props.filters.sort === field && props.filters.order === "desc" ? "asc" : "desc",
    });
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
            aria-label="Search threads"
            placeholder="Search thread or user ID"
            value={props.searchDraft}
            onChange={(event) => props.onSearchChange(event.target.value)}
          />
        </div>
        {props.canManage && (props.selectedSessionIds?.length ?? 0) > 0 ? (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => props.onDelete?.(props.selectedSessionIds ?? [])}
          >
            <Trash /> Delete ({props.selectedSessionIds?.length ?? 0})
          </Button>
        ) : null}
        {(props.selectedSessionIds?.length ?? 0) > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => props.onVisibleSelectionChange?.(props.selectedSessionIds ?? [], false)}
          >
            Clear
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button className="h-8" variant="outline" size="sm" />}>
            Columns <ChevronDown />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-80 w-56 overflow-y-auto">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Visible columns</DropdownMenuLabel>
              {sessionColumnIds.map((column) => (
                <DropdownMenuCheckboxItem
                  key={column}
                  checked={props.filters.columns.includes(column)}
                  disabled={column === "session"}
                  onCheckedChange={(checked) =>
                    props.onChange(
                      {
                        columns: checked
                          ? sessionColumnIds.filter(
                              (item) => props.filters.columns.includes(item) || item === column,
                            )
                          : props.filters.columns.filter((item) => item !== column),
                      },
                      false,
                    )
                  }
                >
                  {sessionColumnLabels[column]}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => props.onChange({ columns: defaultSessionColumns }, false)}
            >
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
              <SessionDataTable
                sessions={props.data.items}
                visibleColumns={props.filters.columns}
                sort={props.filters.sort}
                order={props.filters.order}
                onSort={sort}
                selectedSessionIds={props.selectedSessionIds}
                onSelectionChange={props.onSelectionChange}
                onVisibleSelectionChange={props.onVisibleSelectionChange}
                onDelete={
                  props.canManage ? (sessionId) => props.onDelete?.([sessionId]) : undefined
                }
              />
            );
          }

          return (
            <ExplorerRangeEmptyState
              icon={<MessagesSquare />}
              noun="threads"
              defaultTitle="No threads found"
              defaultText="Try another filter or send traces containing a session or thread ID."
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
          {props.data ? `${formatNumber(props.data.total)} threads` : "Loading threads"}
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
