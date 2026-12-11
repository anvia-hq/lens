import type { TraceSortField, TraceSummary } from "@lens/contracts";
import { Button } from "@lens/ui/components/button";
import { Checkbox } from "@lens/ui/components/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lens/ui/components/table";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { Trash } from "@mynaui/icons-react";
import { Link } from "@tanstack/react-router";
import { useTable } from "@tanstack/react-table";
import { useMemo } from "react";
import { useObservabilityProject } from "../hooks/use-observability-project";
import { defaultTraceColumns, type TraceColumnId } from "../types";
import { dataTableFeatures, traceTableColumns } from "../utils/observability-view";

function ariaSortValue(active: boolean, order?: "asc" | "desc") {
  if (!active) return undefined;

  return order === "asc" ? "ascending" : "descending";
}

export function TraceDataTable(props: {
  traces: TraceSummary[];
  visibleColumns?: TraceColumnId[];
  sort?: TraceSortField;
  order?: "asc" | "desc";
  onSort?: (sort: TraceSortField) => void;
  selectedTraceIds?: string[];
  onTraceSelectionChange?: (traceId: string, selected: boolean) => void;
  onVisibleSelectionChange?: (traceIds: string[], selected: boolean) => void;
  onDelete?: (traceId: string) => void;
  activeTraceId?: string;
  onPeekTrace?: (traceId: string) => void;
}) {
  const { project } = useObservabilityProject();
  const columns = useMemo(
    () =>
      traceTableColumns({
        visible: props.visibleColumns ?? defaultTraceColumns,
        sort: props.sort,
        order: props.order,
        onSort: props.onSort,
      }),
    [props.visibleColumns, props.sort, props.order, props.onSort],
  );
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: props.traces,
    getRowId: (trace) => trace.traceId,
  });
  const selectable = props.onTraceSelectionChange !== undefined;
  const visibleIds = props.traces.map((trace) => trace.traceId);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => props.selectedTraceIds?.includes(id));
  return (
    <div className="min-h-0 w-full flex-1 overflow-auto">
      <Table className="w-full">
        <TableHeader className="sticky top-0 z-10 bg-background">
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {selectable ? (
                <TableHead className="w-10">
                  <WithTooltip
                    align="start"
                    description="Compare keeps 2-4 selected traces; bulk delete accepts up to 100."
                    label="Select all visible traces"
                    side="bottom"
                  >
                    <Checkbox
                      aria-label="Select all visible traces"
                      checked={allVisibleSelected}
                      onCheckedChange={(checked) =>
                        props.onVisibleSelectionChange?.(visibleIds, checked === true)
                      }
                    />
                  </WithTooltip>
                </TableHead>
              ) : null}
              {headerGroup.headers.map((header) => {
                const sortField = header.column.id === "trace" ? "name" : header.column.id;
                const ariaSort = ariaSortValue(
                  Boolean(props.onSort && props.sort === sortField),
                  props.order,
                );
                return (
                  <TableHead key={header.id} aria-sort={ariaSort}>
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </TableHead>
                );
              })}
              {props.onDelete ? <TableHead className="w-10" /> : null}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => {
            const selected = props.selectedTraceIds?.includes(row.original.traceId) ?? false;
            const active = props.activeTraceId === row.original.traceId;
            const selectionLimitReached = (props.selectedTraceIds?.length ?? 0) >= 100;
            return (
              <TableRow
                key={row.id}
                data-state={selected || active ? "selected" : undefined}
                className={props.onPeekTrace ? "cursor-pointer" : undefined}
                onClick={
                  props.onPeekTrace ? () => props.onPeekTrace?.(row.original.traceId) : undefined
                }
              >
                {selectable ? (
                  <TableCell className="w-10" onClick={(event) => event.stopPropagation()}>
                    <Checkbox
                      aria-label={`Select ${row.original.name}`}
                      aria-disabled={!selected && selectionLimitReached}
                      checked={selected}
                      disabled={!selected && selectionLimitReached}
                      onCheckedChange={(checked) =>
                        props.onTraceSelectionChange?.(row.original.traceId, checked === true)
                      }
                    />
                  </TableCell>
                ) : null}
                {row.getAllCells().map((cell) => {
                  const content = <table.FlexRender cell={cell} />;
                  return (
                    <TableCell
                      key={cell.id}
                      onClick={
                        cell.column.id === "trace" || cell.column.id === "open"
                          ? (event) => event.stopPropagation()
                          : undefined
                      }
                    >
                      {cell.column.id === "trace" ||
                      cell.column.id === "open" ||
                      props.onPeekTrace ? (
                        content
                      ) : (
                        <Link
                          className="-m-2 block p-2 text-inherit"
                          to="/$projectId/traces/$traceId"
                          params={{ projectId: project.id, traceId: row.original.traceId }}
                          aria-label={`Open ${row.original.name}`}
                        >
                          {content}
                        </Link>
                      )}
                    </TableCell>
                  );
                })}
                {props.onDelete ? (
                  <TableCell className="w-10" onClick={(event) => event.stopPropagation()}>
                    <WithTooltip label="Delete trace" side="bottom">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Delete ${row.original.name}`}
                        onClick={() => props.onDelete?.(row.original.traceId)}
                      >
                        <Trash />
                      </Button>
                    </WithTooltip>
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
