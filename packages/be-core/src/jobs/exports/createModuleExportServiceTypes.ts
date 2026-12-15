/**
 * @file createModuleExportServiceTypes.ts
 * @description Types for the generic module export service factory.
 */
import type { ExportFormat, ExportColumn, WorkspaceRole } from "@mms/contracts";
import { isSystemMetadataKey } from "@mms/contracts";

export type ModuleCsvExportColumn = { id?: string; label: string };

export type ModuleCsvExportManifestBits = {
  defaultExportFilename: string;
  exportChunkSize: number;
  /** Soft-delete policy; `exportsIncludeDeleted: false` forbids archived rows in exports. */
  softDelete?: { exportsIncludeDeleted?: boolean };
};

export type ModuleExportQueryInput<TQuery> = Omit<TQuery, "includeDeleted"> & {
  includeDeleted?: boolean | "true" | "false" | string;
  includeIds?: Array<string | number>;
};

export type ModuleExportOptions<TCol extends ModuleCsvExportColumn = ModuleCsvExportColumn> = {
  columns?: TCol[];
  filename?: string;
  /** UI language for localized headers; defaults to English. */
  language?: string;
  viewerRole: string;
  /** Tenant role catalog for custom-role permission/clearance resolution. */
  roleCatalog?: readonly WorkspaceRole[];
  chunkSize?: number;
  allowDeleted?: boolean;
  /** Running exported-row count for streamed formats (total is unknown until completion). */
  onProgress?: (current: number) => void;
  /**
   * Output format — defaults to `'csv'`. Direct `buildExport` calls buffer non-CSV formats;
   * the shared job runner streams JSON/XLSX for modules that declare them.
   */
  format?: ExportFormat;
};

export type ModuleExportResult = {
  /** Serialized content — CSV/JSON string, or Base64-encoded XLSX. */
  content: string;
  /** Present for backward compatibility with CSV tests / callers. */
  csv: string;
  filename: string;
  count: number;
  format: ExportFormat;
  contentType: string;
};

export type CreateModuleExportServiceOptions<
  TRow,
  TQuery,
  TCol extends ModuleCsvExportColumn,
  TContext = undefined,
> = {
  manifest: ModuleCsvExportManifestBits;
  normalizeQuery: (
    query: TQuery,
    allowDeleted: boolean,
  ) => TQuery & { includeIds?: Array<string | number> };
  prepareExport: (
    options: ModuleExportOptions & { columns?: TCol[] },
  ) => { columns: TCol[]; context: TContext } | Promise<{ columns: TCol[]; context: TContext }>;
  loadByIds: (ids: string[]) => Promise<TRow[]>;
  loadByIdsWithQuery?: (
    ids: string[],
    query: TQuery & { includeIds?: Array<string | number> },
  ) => Promise<TRow[]>;
  loadPage: (
    query: TQuery & { includeIds?: Array<string | number> },
    page: number,
    limit: number,
    afterId?: string,
  ) => Promise<{ rows: TRow[]; hasMore: boolean; nextCursor?: string }>;
  /** Module-supplied CSV data-chunk generator for the streaming CSV path. */
  yieldDataChunks: (
    rows: TRow[],
    columns: TCol[],
    chunkSize: number,
    context: TContext,
  ) => Generator<string, void, undefined>;
  /**
   * Optional execution-time row sanitizer (PII/field visibility). Runs before CSV chunk
   * generation and before the buffered JSON/XLSX grid is built.
   */
  sanitizeRows?: (rows: TRow[], context: TContext) => TRow[];
  /** Optional cell extractor used for non-CSV formats (JSON / XLSX). */
  extractCell?: (row: TRow, columnId: string) => string | number | boolean | null | undefined;
};

/** Normalizes module columns to standard ExportColumn format, enforcing Field Whitelist. */
export function normalizeExportColumns<TCol extends ModuleCsvExportColumn>(
  columns: TCol[],
): ExportColumn[] {
  return columns
    .filter((col) => !isSystemMetadataKey(col.id ?? "") && !isSystemMetadataKey(col.label))
    .map((col) => ({
      id: col.id ?? col.label,
      label: col.label,
    }));
}
