import ExcelJS from "exceljs";
import { PassThrough } from "node:stream";
import { buildTenantExportFilename, type ExportColumn } from "@mms/contracts";
import { getRequestTenant } from "../../http/tenantContext.js";
import {
  CsvExportLimitError,
  MODULE_STREAM_EXPORT_MAX_BYTES,
  MODULE_STREAM_EXPORT_MAX_ROWS,
} from "./csvExportStreamFactory.js";

type RowBatch<T> = AsyncIterable<T[]>;
type ExtractCell<T> = (row: T, columnId: string) => string | number | boolean | null | undefined;

/**
 * The module manifest is the SSOT for soft-delete export policy. `exportsIncludeDeleted:
 * false` forbids archived rows in exports regardless of the caller's trash permission
 * (`mms-reports.md` §7 · `docs/soft-delete.md` §5 & §7.6).
 */
export function effectiveAllowDeleted(
  manifest: { softDelete?: { exportsIncludeDeleted?: boolean } },
  allowDeleted: boolean | undefined,
): boolean {
  return allowDeleted === true && manifest.softDelete?.exportsIncludeDeleted !== false;
}

export async function* iterateExportRowBatches<TRow>(options: {
  includeIds?: Array<string | number>;
  batchSize: number;
  loadByIds: (ids: string[]) => Promise<TRow[]>;
  loadPage: (
    page: number,
    limit: number,
    afterId?: string,
  ) => Promise<{ rows: TRow[]; hasMore: boolean; nextCursor?: string }>;
  sanitizeRows?: (rows: TRow[]) => TRow[];
}): AsyncGenerator<TRow[], void, undefined> {
  const { includeIds: rawIncludeIds, batchSize, loadByIds, loadPage, sanitizeRows } = options;
  const includeIds = rawIncludeIds?.map(String).filter(Boolean);
  const sanitize = (rows: TRow[]): TRow[] => (sanitizeRows ? sanitizeRows(rows) : rows);

  if (includeIds && includeIds.length > 0) {
    for (let i = 0; i < includeIds.length; i += batchSize) {
      const rows = await loadByIds(includeIds.slice(i, i + batchSize));
      if (rows.length > 0) yield sanitize(rows);
    }
    return;
  }

  let page = 1;
  let currentCursor: string | undefined;
  for (;;) {
    const pageResult = await loadPage(page, batchSize, currentCursor);
    if (pageResult.hasMore && pageResult.rows.length === 0) {
      throw new Error(
        `Export pager reported hasMore=true with zero rows on page ${page}; ` +
          "refusing to loop forever. Return hasMore=false or the next rows.",
      );
    }
    if (pageResult.rows.length > 0) yield sanitize(pageResult.rows);
    if (!pageResult.hasMore) break;
    currentCursor = pageResult.nextCursor;
    page += 1;
  }
}

export function tooManyMaterializedRowsError(
  maxRows: number,
): Error & { statusCode: number; type: string } {
  const error = new Error(
    `This export exceeds ${maxRows.toLocaleString()} rows. ` +
      "Narrow the filters or use a streamed background export.",
  ) as Error & { statusCode: number; type: string };
  error.statusCode = 413;
  error.type = "payload_too_large";
  return error;
}

/** Replaces a known export extension when the module's default filename is `.csv`. */
export function resolveFormatFilename(rawFilename: string, ext: string): string {
  const stripped = rawFilename.replace(/\.(csv|json|xlsx)$/i, "");
  const base = stripped.toLowerCase().endsWith(ext) ? stripped : `${stripped}${ext}`;
  return buildTenantExportFilename(getRequestTenant(), base);
}

export async function* generateJsonStreamChunks<T>(options: {
  rowBatches: RowBatch<T>;
  columns: ExportColumn[];
  filename: string;
  extractCell: ExtractCell<T>;
  onProgress?: (current: number) => void;
}): AsyncGenerator<string, { count: number; filename: string }, undefined> {
  const { rowBatches, columns, filename, extractCell, onProgress } = options;
  let count = 0;
  let totalBytes = 1;
  let first = true;
  yield "[";

  for await (const rows of rowBatches) {
    if (count + rows.length > MODULE_STREAM_EXPORT_MAX_ROWS) {
      throw new CsvExportLimitError(
        `JSON export exceeds the maximum of ${MODULE_STREAM_EXPORT_MAX_ROWS} rows`,
      );
    }
    for (const row of rows) {
      const object: Record<string, unknown> = {};
      for (const column of columns) {
        const id = column.id ?? column.label;
        const value = extractCell(row, id);
        object[column.label] = value === "" || value === undefined ? null : value;
      }
      const text = `${first ? "" : ","}${JSON.stringify(object) ?? "{}"}`;
      totalBytes += Buffer.byteLength(text, "utf8");
      if (totalBytes > MODULE_STREAM_EXPORT_MAX_BYTES) {
        throw new CsvExportLimitError(
          `JSON export exceeds the maximum of ${MODULE_STREAM_EXPORT_MAX_BYTES} bytes`,
        );
      }
      yield text;
      first = false;
      count += 1;
    }
    onProgress?.(count);
  }

  totalBytes += 1;
  if (totalBytes > MODULE_STREAM_EXPORT_MAX_BYTES) {
    throw new CsvExportLimitError(
      `JSON export exceeds the maximum of ${MODULE_STREAM_EXPORT_MAX_BYTES} bytes`,
    );
  }
  yield "]";
  return { count, filename };
}

export async function* generateXlsxStreamChunks<T>(options: {
  rowBatches: RowBatch<T>;
  columns: ExportColumn[];
  filename: string;
  extractCell: ExtractCell<T>;
  onProgress?: (current: number) => void;
}): AsyncGenerator<Uint8Array, { count: number; filename: string }, undefined> {
  const { rowBatches, columns, filename, extractCell, onProgress } = options;
  const passThrough = new PassThrough();
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: passThrough,
    useStyles: true,
    useSharedStrings: true,
  });
  const worksheet = workbook.addWorksheet("Export");
  worksheet.columns = columns.map((column) => ({
    header: column.label,
    width: Math.min(Math.max(column.label.length + 4, 12), 50),
  }));
  worksheet.getRow(1).font = { bold: true };

  let count = 0;
  let writerError: unknown;
  const writer = (async () => {
    for await (const rows of rowBatches) {
      if (count + rows.length > MODULE_STREAM_EXPORT_MAX_ROWS) {
        throw new CsvExportLimitError(
          `XLSX export exceeds the maximum of ${MODULE_STREAM_EXPORT_MAX_ROWS} rows`,
        );
      }
      for (const row of rows) {
        const cells = columns.map((column) => {
          const id = column.id ?? column.label;
          const value = extractCell(row, id);
          return value === null || value === undefined ? "" : value;
        });
        worksheet.addRow(cells).commit();
        count += 1;
      }
      onProgress?.(count);
    }
    worksheet.commit();
    await workbook.commit();
    passThrough.end();
  })().catch((error) => {
    writerError = error;
    if (!passThrough.destroyed) {
      passThrough.destroy(error instanceof Error ? error : new Error(String(error)));
    }
  });

  let totalBytes = 0;
  try {
    for await (const chunk of passThrough) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buffer.length;
      if (totalBytes > MODULE_STREAM_EXPORT_MAX_BYTES) {
        throw new CsvExportLimitError(
          `XLSX export exceeds the maximum of ${MODULE_STREAM_EXPORT_MAX_BYTES} bytes`,
        );
      }
      yield buffer;
    }
  } finally {
    if (!passThrough.destroyed) passThrough.destroy();
    await writer;
  }
  if (writerError) throw writerError;
  return { count, filename };
}
