import * as React from "react";
import { cn } from "../utils";

const TableContext = React.createContext<{ stickyHeader?: boolean }>({});

export interface TableProps extends React.HTMLAttributes<HTMLTableElement> {
  containerClassName?: string;
  stickyHeader?: boolean;
  scrollRegionLabel?: string | false;
  ref?: React.Ref<HTMLTableElement>;
}

export function Table({
  className,
  containerClassName,
  stickyHeader,
  scrollRegionLabel = "Scrollable table",
  children,
  ref,
  ...props
}: TableProps) {
  const tableContextValue = React.useMemo(() => ({ stickyHeader }), [stickyHeader]);
  const isRegion = Boolean(scrollRegionLabel);

  return (
    <TableContext.Provider value={tableContextValue}>
      <div
        role={isRegion ? "region" : undefined}
        aria-label={typeof scrollRegionLabel === "string" ? scrollRegionLabel : undefined}
        tabIndex={isRegion ? 0 : undefined}
        data-slot="table-container"
        className={cn(
          "@container relative w-full max-w-full overflow-x-auto focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/40 [overflow-anchor:none]",
          containerClassName,
        )}
      >
        <table
          ref={ref}
          role="table"
          data-slot="table"
          className={cn("w-full caption-bottom text-sm", className)}
          {...props}
        >
          {children}
        </table>
      </div>
    </TableContext.Provider>
  );
}
Table.displayName = "Table";

export interface TableHeaderProps extends React.HTMLAttributes<HTMLTableSectionElement> {
  sticky?: boolean;
  ref?: React.Ref<HTMLTableSectionElement>;
}

export function TableHeader({ className, sticky, ref, ...props }: TableHeaderProps) {
  const tableCtx = React.useContext(TableContext);
  const isSticky = sticky ?? tableCtx.stickyHeader;
  return (
    <thead
      data-slot="table-header"
      ref={ref}
      className={cn(
        "[&_tr]:border-b",
        isSticky &&
          "sticky top-0 z-sticky bg-background/95 backdrop-blur-xs shadow-2xs sticky-scroll-state transition-shadow",
        className,
      )}
      {...props}
    />
  );
}
TableHeader.displayName = "TableHeader";

export const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    ref={ref}
    data-slot="table-body"
    className={cn("[&_tr:last-child]:border-0", className)}
    {...props}
  />
));
TableBody.displayName = "TableBody";

export interface TableFooterProps extends React.HTMLAttributes<HTMLTableSectionElement> {
  sticky?: boolean;
  ref?: React.Ref<HTMLTableSectionElement>;
}

export function TableFooter({ className, sticky, ref, ...props }: TableFooterProps) {
  return (
    <tfoot
      data-slot="table-footer"
      ref={ref}
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        sticky && "sticky bottom-0 z-elevated bg-background/95 backdrop-blur-xs",
        className,
      )}
      {...props}
    />
  );
}
TableFooter.displayName = "TableFooter";

export interface TableRowProps extends React.HTMLAttributes<HTMLTableRowElement> {
  isFocusable?: boolean;
  ref?: React.Ref<HTMLTableRowElement>;
}

export function TableRow({ className, isFocusable, tabIndex, ref, ...props }: TableRowProps) {
  return (
    <tr
      ref={ref}
      role="row"
      data-slot="table-row"
      tabIndex={isFocusable ? (tabIndex ?? 0) : tabIndex}
      className={cn(
        "border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted",
        isFocusable &&
          "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-inset",
        className,
      )}
      {...props}
    />
  );
}
TableRow.displayName = "TableRow";

export { TableHead, TableHeadCell } from "./TableHead";
export { TableCell } from "./TableCell";

export const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption
    ref={ref}
    data-slot="table-caption"
    className={cn("mt-4 text-sm text-muted-foreground", className)}
    {...props}
  />
));
TableCaption.displayName = "TableCaption";
