import React from "react";
import { ArrowUpDown, ChevronDown, ChevronUp } from "lucide-react";
import { ResizableTableHead } from "./ResizableTableHead";
import type { TableCellAlign, TableCellVariant } from "@mms/ui";
import { cn } from "@mms/ui";

/** Canonical Work-table header typography — shared by data columns and the actions column. */
export const MODULE_TABLE_HEAD_TYPOGRAPHY_CLASS =
  "text-xs font-semibold text-muted-foreground uppercase tracking-wide";

/** Canonical Work-table header cell chrome — SSOT for header typography/padding across module tables. */
export const MODULE_TABLE_HEAD_CLASS = `px-4 py-3 text-start ${MODULE_TABLE_HEAD_TYPOGRAPHY_CLASS}`;

export interface ModuleTableHeaderCellProps {
  columnKey: string;
  width?: number;
  /** Narrowest width the resize handle allows (defaults to the global minimum). */
  minWidth?: number;
  onResize?: (columnKey: string, width: number) => void;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  /** Sort key this column maps to. When provided, the cell renders sortable chrome (chevron + aria-sort). */
  sortKey?: string | null;
  /** Currently active sort field. */
  activeSortField?: string | null;
  sortDir?: "asc" | "desc";
  onSort?: (field: string) => void;
  /** SR announcement when the sort direction changes (columnKey, next dir). */
  onSortAnnounce?: (columnKey: string, dir: "asc" | "desc") => void;
  /** SR announcement on column resize (forwarded to ResizableTableHead). */
  onResizeAnnounce?: (columnKey: string, width: number) => void;
  noWrap?: boolean;
  truncate?: boolean;
  align?: TableCellAlign;
  variant?: TableCellVariant;
  /** Drop indicator marker during column header drag-to-reorder. */
  dropIndicator?: React.ReactNode;
  /** Ref to suppress sort onClick if header was dragged. */
  suppressSortClick?: React.RefObject<boolean>;
  /** Additional props forwarded to the <th> element (e.g. pointer listeners, data attributes). */
  thProps?: React.ThHTMLAttributes<HTMLTableCellElement>;
}

export const ModuleTableHeaderCell = function ModuleTableHeaderCell({
  columnKey,
  width,
  minWidth,
  onResize,
  className,
  style,
  children,
  sortKey,
  activeSortField,
  sortDir = "asc",
  onSort,
  onSortAnnounce,
  onResizeAnnounce,
  noWrap,
  truncate,
  align,
  variant,
  dropIndicator,
  suppressSortClick,
  thProps,
}: ModuleTableHeaderCellProps): React.JSX.Element {
  const sortable = Boolean(sortKey);
  const isSorted = sortable && activeSortField === sortKey;
  const ariaSort = isSorted ? (sortDir === "asc" ? "ascending" : "descending") : "none";
  const isEnd =
    align === "end" || align === "right" || variant === "number" || variant === "currency";
  const isCenter = align === "center" || variant === "badge" || variant === "action";
  const { align: _thAlign, className: thClassName, ...restThProps } = thProps ?? {};

  return (
    <ResizableTableHead
      columnKey={columnKey}
      width={width}
      minWidth={minWidth}
      onResize={onResize}
      onResizeAnnounce={onResizeAnnounce}
      style={style}
      aria-sort={ariaSort}
      noWrap={noWrap}
      truncate={truncate}
      align={align}
      variant={variant}
      className={cn(MODULE_TABLE_HEAD_CLASS, className, thClassName)}
      {...restThProps}
    >
      {dropIndicator}
      {sortable && onSort ? (
        <button
          type="button"
          onClick={() => {
            if (suppressSortClick?.current) return;
            const nextDir = isSorted ? (sortDir === "asc" ? "desc" : "asc") : "asc";
            onSort(sortKey as string);
            onSortAnnounce?.(columnKey, nextDir);
          }}
          className={cn(
            // Preflight resets `text-transform` on buttons, so sortable headers
            // restate the header's `uppercase` to match the plain-text columns.
            // The 16px text keeps the header dense, but a 44px `::after` overlay
            // makes the whole header cell the sort target (WCAG 2.2 2.5.8 / the
            // project's 44px floor) without growing the row. The end-edge resize
            // handle keeps its own elevated layer, so dragging still wins.
            "group/sort relative flex w-full items-center gap-1 uppercase cursor-pointer select-none hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm",
            "after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2 after:content-['']",
            isEnd
              ? "justify-end text-end"
              : isCenter
                ? "justify-center text-center"
                : "justify-start text-start",
          )}
        >
          <span
            className="min-w-0 truncate"
            title={typeof children === "string" ? children : undefined}
          >
            {children}
          </span>
          {isSorted ? (
            sortDir === "asc" ? (
              <ChevronUp className="w-3 h-3 shrink-0 text-primary" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3 h-3 shrink-0 text-primary" aria-hidden="true" />
            )
          ) : (
            <ArrowUpDown
              className="w-3 h-3 shrink-0 opacity-40 group-hover/sort:opacity-80 group-focus-visible/sort:opacity-80 transition-opacity"
              aria-hidden="true"
            />
          )}
        </button>
      ) : (
        children
      )}
    </ResizableTableHead>
  );
};
