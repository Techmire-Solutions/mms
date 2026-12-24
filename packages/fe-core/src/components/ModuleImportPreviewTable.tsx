import React from "react";
import { Badge, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@mms/ui";
import { useTranslation } from "../i18n/index.js";
import { stringifyFailedCell } from "../backgroundJobs/moduleCsvImportFileParser.js";

/** Rows shown in the preview; the counts above it cover the whole file. */
const PREVIEW_ROWS = 10;
/** Columns shown; the first mapped columns carry the identity fields. */
const PREVIEW_COLUMNS = 5;

export type ModuleImportRowState = "ready" | "error" | "existing" | "changed";

export interface ModuleImportPreviewTableProps<TRow> {
  rows: TRow[];
  rowNumbers: number[];
  columns: Array<{ key: string; header: string }>;
  /** Row state by file row; rows not listed are ready to import. */
  rowStates: ReadonlyMap<number, ModuleImportRowState>;
}

const STATE_TONE = {
  ready: "success",
  error: "destructive",
  existing: "warning",
  changed: "info",
} as const;
const STATE_LABEL = {
  ready: "module.import.preview.ready",
  error: "module.import.preview.error",
  existing: "module.import.preview.existing",
  changed: "module.import.preview.changed",
} as const;

/** Read-only preview of the first parsed rows with the import status of each. */
export function ModuleImportPreviewTable<TRow>({
  rows,
  rowNumbers,
  columns,
  rowStates,
}: ModuleImportPreviewTableProps<TRow>): React.JSX.Element | null {
  const { t } = useTranslation();
  const visibleColumns = columns
    .filter((column) =>
      rows.some((row) => stringifyFailedCell((row as Record<string, unknown>)[column.key]) !== ""),
    )
    .slice(0, PREVIEW_COLUMNS);
  if (rows.length === 0 || visibleColumns.length === 0) return null;

  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-foreground">
        {t("module.import.preview.title", {
          shown: Math.min(rows.length, PREVIEW_ROWS),
          total: rows.length,
        })}
      </p>
      <div className="max-h-64 overflow-auto rounded-md border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-14">{t("module.import.preview.row")}</TableHead>
              {visibleColumns.map((column) => (
                <TableHead key={column.key}>{column.header}</TableHead>
              ))}
              <TableHead>{t("module.import.preview.status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, PREVIEW_ROWS).map((row, index) => {
              const fileRow = rowNumbers[index] ?? index + 2;
              const state = rowStates.get(fileRow) ?? "ready";
              return (
                <TableRow key={fileRow}>
                  <TableCell className="text-xs text-muted-foreground">{fileRow}</TableCell>
                  {visibleColumns.map((column) => (
                    <TableCell key={column.key} className="max-w-40 truncate text-xs">
                      {stringifyFailedCell((row as Record<string, unknown>)[column.key])}
                    </TableCell>
                  ))}
                  <TableCell>
                    <Badge tone={STATE_TONE[state]}>{t(STATE_LABEL[state])}</Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
