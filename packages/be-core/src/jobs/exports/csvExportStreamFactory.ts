import { Readable } from "node:stream";
import { buildCsvContent, isQueryFlagTrue } from "@mms/contracts";

function positiveEnvInt(name: string, fallback: number): number {
  const parsed = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/** Hard ceiling for a streamed CSV export (row count is checked before yielding a batch). */
export const MODULE_STREAM_EXPORT_MAX_ROWS = positiveEnvInt("EXPORT_STREAM_MAX_ROWS", 500_000);
/** Hard ceiling for a streamed CSV export (bytes are checked before writing a chunk). */
export const MODULE_STREAM_EXPORT_MAX_BYTES = positiveEnvInt(
  "EXPORT_STREAM_MAX_BYTES",
  512 * 1024 * 1024,
);

/** Thrown when a CSV export would exceed its configured safety ceiling. */
export class CsvExportLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CsvExportLimitError";
  }
}

export type CsvExportMeta = { count: number; filename: string };

export type CsvExportPageResult<TRow> = {
  rows: TRow[];
  hasMore: boolean;
  nextCursor?: string;
};

export type CsvStreamFactoryOptions<TRow, TCol extends { label: string }> = {
  filename: string;
  chunkSize: number;
  columns: TCol[];
  includeIds?: string[];
  loadByIds: (ids: string[]) => Promise<TRow[]>;
  loadPage: (page: number, limit: number, afterId?: string) => Promise<CsvExportPageResult<TRow>>;
  /** Yield CSV data chunks for one batch (no header). */
  yieldDataChunks: (
    rows: TRow[],
    columns: TCol[],
    chunkSize: number,
  ) => Generator<string, void, undefined>;
  /** Called with the running row count after each persisted batch (unknown total). */
  onProgress?: (exported: number) => void;
  /** Safety ceiling overrides (defaults are the shared stream constants). */
  maxRows?: number;
  maxBytes?: number;
};

/** Coerce export query includeDeleted flags; strip when allowDeleted is false. */
export function normalizeIncludeDeletedFlag(
  value: unknown,
  allowDeleted: boolean,
): boolean | undefined {
  if (!allowDeleted) return undefined;
  if (value === undefined || value === null) return undefined;
  return isQueryFlagTrue(value);
}

/**
 * Async generator: CSV header → selection by ids OR SQL page-walk.
 * Module services supply loaders + domain yieldDataChunks.
 */
export async function* generateCsvStreamChunks<TRow, TCol extends { label: string }>(
  options: CsvStreamFactoryOptions<TRow, TCol>,
): AsyncGenerator<string, CsvExportMeta, undefined> {
  const {
    filename,
    chunkSize,
    columns,
    includeIds,
    loadByIds,
    loadPage,
    yieldDataChunks,
    maxRows = MODULE_STREAM_EXPORT_MAX_ROWS,
    maxBytes = MODULE_STREAM_EXPORT_MAX_BYTES,
    onProgress,
  } = options;

  const header = buildCsvContent([columns.map((col) => col.label)]);
  let totalBytes = Buffer.byteLength(header, "utf8");
  if (totalBytes > maxBytes) {
    throw new CsvExportLimitError(
      `CSV export exceeds the maximum of ${maxBytes} bytes (header alone is ${totalBytes} bytes)`,
    );
  }
  yield header;

  const batchSize = Math.min(Math.max(1, chunkSize), 250);
  let exported = 0;

  const yieldRows = function* (rows: TRow[]): Generator<string, void, undefined> {
    if (exported + rows.length > maxRows) {
      throw new CsvExportLimitError(`CSV export exceeds the maximum of ${maxRows} rows`);
    }
    for (const chunk of yieldDataChunks(rows, columns, batchSize)) {
      totalBytes += Buffer.byteLength(chunk, "utf8");
      if (totalBytes > maxBytes) {
        throw new CsvExportLimitError(`CSV export exceeds the maximum of ${maxBytes} bytes`);
      }
      yield chunk;
    }
    exported += rows.length;
    onProgress?.(exported);
  };

  if (includeIds && includeIds.length > 0) {
    for (let i = 0; i < includeIds.length; i += batchSize) {
      const idChunk = includeIds.slice(i, i + batchSize);
      const rows = await loadByIds(idChunk);
      if (rows.length > 0) {
        yield* yieldRows(rows);
      }
    }
    return { count: exported, filename };
  }

  let page = 1;
  let currentCursor: string | undefined = undefined;
  for (;;) {
    const pageResult = await loadPage(page, batchSize, currentCursor);
    if (pageResult.hasMore && pageResult.rows.length === 0) {
      throw new Error(
        `CSV export pager reported hasMore=true with zero rows on page ${page}; ` +
          "refusing to loop forever. Return hasMore=false or the next rows.",
      );
    }
    if (pageResult.rows.length > 0) {
      yield* yieldRows(pageResult.rows);
    }
    if (!pageResult.hasMore) {
      return { count: exported, filename };
    }
    // Cursor paging only exists when the pager produces `nextCursor` (id keyset
    // mode). Without it, keep OFFSET paging (`page += 1`) so the caller's sort
    // stays in force — advancing the cursor from the last row's id would switch
    // the next page to `ORDER BY id` and silently drop rows that sort before it.
    currentCursor = pageResult.nextCursor;
    page += 1;
  }
}

export function streamCsvExportFromGenerator(
  generator: AsyncGenerator<string, CsvExportMeta, undefined>,
  options?: { highWaterMark?: number },
): Readable {
  return Readable.from(generator, {
    highWaterMark: options?.highWaterMark ?? 16384,
    objectMode: false,
  });
}

/** Streams any format's async generator (CSV/JSON text chunks or XLSX binary chunks). */
export function streamExportFromGenerator(
  generator: AsyncGenerator<string | Uint8Array, CsvExportMeta, undefined>,
  options?: { highWaterMark?: number },
): Readable {
  return Readable.from(generator, {
    highWaterMark: options?.highWaterMark ?? 16384,
    objectMode: false,
  });
}

/** Memory-safe cap for buffered (non-streamed) CSV exports. */
export const MODULE_CSV_EXPORT_MAX_BYTES = 50 * 1024 * 1024; // 50MB
/** Memory-safe record cap for buffered (non-streamed) CSV exports. */
export const MODULE_CSV_EXPORT_MAX_RECORDS = 5000;

export async function buildCsvExportFromGenerator(
  generator: AsyncGenerator<string, CsvExportMeta, undefined>,
  fallbackFilename: string,
  maxBytes: number = MODULE_CSV_EXPORT_MAX_BYTES,
  maxRecords: number = MODULE_CSV_EXPORT_MAX_RECORDS,
): Promise<{ csv: string; filename: string; count: number }> {
  const chunks: string[] = [];
  let totalBytes = 0;
  let estimatedRowCount = 0;
  let isHeader = true;
  let step = await generator.next();
  while (!step.done) {
    const chunk = step.value;
    totalBytes += Buffer.byteLength(chunk, "utf8");
    if (totalBytes > maxBytes) {
      throw new CsvExportLimitError(
        `Export exceeds maximum of ${maxBytes} bytes. Use the streaming download instead.`,
      );
    }
    if (isHeader) {
      isHeader = false;
    } else {
      let newlines = 0;
      for (let i = 0; i < chunk.length; i++) {
        if (chunk.charCodeAt(i) === 10) newlines++;
      }
      estimatedRowCount += newlines;
      if (estimatedRowCount > maxRecords) {
        throw new CsvExportLimitError(
          `Export exceeds in-memory cap of ${maxRecords} records (${estimatedRowCount}+ records). Use streaming export or background job export.`,
        );
      }
    }
    chunks.push(chunk);
    step = await generator.next();
  }
  const meta = step.value;
  if (meta && meta.count > maxRecords) {
    throw new CsvExportLimitError(
      `Export exceeds in-memory cap of ${maxRecords} records (${meta.count} records). Use streaming export or background job export.`,
    );
  }
  return {
    csv: chunks.join(""),
    filename: meta?.filename || fallbackFilename,
    count: meta?.count ?? 0,
  };
}
