"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export interface DataTableColumn<T> {
  id: string;
  header: string;
  align?: "left" | "right";
  sortable?: boolean;
  visible?: boolean;
  headerClassName?: string;
  cellClassName?: string;
  render: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  rows: readonly T[];
  columns: readonly DataTableColumn<T>[];
  getRowId: (row: T) => string;
  selectable?: boolean;
  selectedIds?: readonly string[];
  onToggleRow?: (id: string) => void;
  onToggleAll?: () => void;
  sortKey?: string;
  sortDir?: "asc" | "desc";
  onSort?: (columnId: string) => void;
  onRowClick?: (row: T) => void;
  emptyState?: ReactNode;
  ariaLabel: string;
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  selectable = false,
  selectedIds = [],
  onToggleRow,
  onToggleAll,
  sortKey,
  sortDir,
  onSort,
  onRowClick,
  emptyState,
  ariaLabel,
}: DataTableProps<T>) {
  const visibleColumns = columns.filter((col) => col.visible !== false);
  const allSelected =
    rows.length > 0 && rows.every((row) => selectedIds.includes(getRowId(row)));
  const someSelected =
    !allSelected && rows.some((row) => selectedIds.includes(getRowId(row)));

  if (rows.length === 0 && emptyState) {
    return <div className="p-6">{emptyState}</div>;
  }

  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={ariaLabel}
      className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <table className="w-full min-w-[760px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-y border-border bg-background/50 text-[11px] font-medium text-tertiary">
            {selectable ? (
              <th scope="col" className="w-10 py-2.5 pl-4 pr-2">
                <Checkbox
                  checked={allSelected}
                  indeterminate={someSelected}
                  onCheckedChange={() => onToggleAll?.()}
                  ariaLabel="Select all visible rows"
                />
              </th>
            ) : null}

            {visibleColumns.map((col, idx) => {
              const isSorted = sortKey === col.id;
              return (
                <th
                  key={col.id}
                  scope="col"
                  className={cn(
                    "py-2.5 px-3 font-medium whitespace-nowrap",
                    !selectable && idx === 0 && "pl-5",
                    idx === visibleColumns.length - 1 && "pr-5",
                    col.align === "right" && "text-right",
                    col.headerClassName
                  )}
                >
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.id)}
                      className={cn(
                        "inline-flex items-center gap-1 transition-colors hover:text-foreground cursor-pointer",
                        col.align === "right" && "flex-row-reverse"
                      )}
                    >
                      <span>{col.header}</span>
                      {isSorted ? (
                        sortDir === "asc" ? (
                          <ArrowUp className="h-3 w-3 text-primary" />
                        ) : (
                          <ArrowDown className="h-3 w-3 text-primary" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-50" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody className="divide-y divide-border">
          {rows.map((row) => {
            const rowId = getRowId(row);
            const isSelected = selectedIds.includes(rowId);

            return (
              <tr
                key={rowId}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  "transition-colors duration-150",
                  onRowClick && "cursor-pointer",
                  isSelected
                    ? "bg-primary-light/40 hover:bg-primary-light/60"
                    : "hover:bg-accent/50"
                )}
              >
                {selectable ? (
                  <td
                    className="w-10 py-3 pl-4 pr-2"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => onToggleRow?.(rowId)}
                      ariaLabel={`Select row ${rowId}`}
                    />
                  </td>
                ) : null}

                {visibleColumns.map((col, idx) => (
                  <td
                    key={col.id}
                    className={cn(
                      "px-3 py-3 align-middle",
                      !selectable && idx === 0 && "pl-5",
                      idx === visibleColumns.length - 1 && "pr-5",
                      col.align === "right" && "text-right tabular-nums",
                      col.cellClassName
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

