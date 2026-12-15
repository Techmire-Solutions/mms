/**
 * @file createModuleExportService.ts
 * @description Generic module export service factory with multi-format support (CSV/JSON/XLSX).
 */
import type { ExportFormat } from "@mms/contracts";
import {
  buildTenantExportFilename,
  buildExportGrid,
  ensureAppLanguagePack,
  localizeTransferColumns,
} from "@mms/contracts";
import {
  buildCsvExportFromGenerator,
  generateCsvStreamChunks,
  streamExportFromGenerator,
} from "./csvExportStreamFactory.js";
import { getSerializer } from "./exportSerializerResolver.js";
import {
  effectiveAllowDeleted,
  generateJsonStreamChunks,
  generateXlsxStreamChunks,
  iterateExportRowBatches,
  resolveFormatFilename,
  tooManyMaterializedRowsError,
} from "./streamingExportFormats.js";

/** JSON/XLSX materialize the result set; cap it at 10,000 to prevent worker heap OOM. */
export const MAX_MATERIALIZED_EXPORT_ROWS = 10_000;
import { getRequestTenant } from "../../http/tenantContext.js";
import { xlsxSerializer } from "./xlsxExportSerializer.js";
import {
  normalizeExportColumns,
  type CreateModuleExportServiceOptions,
  type ModuleCsvExportColumn,
  type ModuleExportOptions,
  type ModuleExportResult,
} from "./createModuleExportServiceTypes.js";

export * from "./createModuleExportServiceTypes.js";

function resolveFilename(rawFilename: string, ext: string): string {
  const base = rawFilename.endsWith(ext) ? rawFilename : `${rawFilename}${ext}`;
  return buildTenantExportFilename(getRequestTenant(), base);
}

export function createModuleExportService<
  TRow,
  TQuery,
  TCol extends ModuleCsvExportColumn,
  TContext = undefined,
>(options: CreateModuleExportServiceOptions<TRow, TQuery, TCol, TContext>) {
  async function* generateCsvFormatStreamChunks(
    query: TQuery,
    exportOptions: ModuleExportOptions & { columns?: TCol[] },
  ): AsyncGenerator<string, { count: number; filename: string }, undefined> {
    const normalized = options.normalizeQuery(
      query,
      effectiveAllowDeleted(options.manifest, exportOptions.allowDeleted),
    );
    const includeIds = normalized.includeIds?.map(String).filter(Boolean);
    const prepared = await options.prepareExport(exportOptions);
    await ensureAppLanguagePack(exportOptions.language ?? "en");
    const columns = localizeTransferColumns(prepared.columns, exportOptions.language ?? "en");
    const rawFilename = exportOptions.filename?.trim() || options.manifest.defaultExportFilename;
    const filename = resolveFilename(rawFilename, ".csv");
    const chunkSize = Math.max(1, exportOptions.chunkSize ?? options.manifest.exportChunkSize);

    const loadChunk = (ids: string[]) =>
      options.loadByIdsWithQuery
        ? options.loadByIdsWithQuery(ids, normalized)
        : options.loadByIds(ids);

    return yield* generateCsvStreamChunks({
      filename,
      chunkSize,
      columns,
      includeIds,
      loadByIds: loadChunk,
      loadPage: async (page, limit, afterId) => options.loadPage(normalized, page, limit, afterId),
      onProgress: exportOptions.onProgress,
      yieldDataChunks: (rows, cols, size) => {
        const safeRows = options.sanitizeRows
          ? options.sanitizeRows(rows as TRow[], prepared.context)
          : (rows as TRow[]);
        return options.yieldDataChunks(safeRows, cols as TCol[], size, prepared.context);
      },
    });
  }

  function iterateExportRows(
    normalized: TQuery & { includeIds?: Array<string | number> },
    prepared: { columns: TCol[]; context: TContext },
    exportOptions: ModuleExportOptions,
  ) {
    const batchSize = Math.min(
      Math.max(1, exportOptions.chunkSize ?? options.manifest.exportChunkSize),
      250,
    );
    return iterateExportRowBatches<TRow>({
      includeIds: normalized.includeIds,
      batchSize,
      loadByIds: (ids) =>
        options.loadByIdsWithQuery
          ? options.loadByIdsWithQuery(ids, normalized)
          : options.loadByIds(ids),
      loadPage: (page, limit, afterId) => options.loadPage(normalized, page, limit, afterId),
      sanitizeRows: (rows) =>
        options.sanitizeRows ? options.sanitizeRows(rows, prepared.context) : rows,
    });
  }

  async function* generateJsonFormatStreamChunks(
    query: TQuery,
    exportOptions: ModuleExportOptions & { columns?: TCol[] },
  ): AsyncGenerator<string, { count: number; filename: string }, undefined> {
    const normalized = options.normalizeQuery(
      query,
      effectiveAllowDeleted(options.manifest, exportOptions.allowDeleted),
    );
    const prepared = await options.prepareExport(exportOptions);
    const language = exportOptions.language ?? "en";
    await ensureAppLanguagePack(language);
    const columns = normalizeExportColumns(localizeTransferColumns(prepared.columns, language));
    const extractCell = options.extractCell;
    if (!extractCell) {
      throw new Error('Format "json" requires extractCell to be defined in options.');
    }
    const rawFilename = exportOptions.filename?.trim() || options.manifest.defaultExportFilename;
    const filename = resolveFormatFilename(rawFilename, ".json");
    return yield* generateJsonStreamChunks({
      rowBatches: iterateExportRows(normalized, prepared, exportOptions),
      columns,
      filename,
      extractCell,
      onProgress: exportOptions.onProgress,
    });
  }

  async function* generateXlsxFormatStreamChunks(
    query: TQuery,
    exportOptions: ModuleExportOptions & { columns?: TCol[] },
  ): AsyncGenerator<Uint8Array, { count: number; filename: string }, undefined> {
    const normalized = options.normalizeQuery(
      query,
      effectiveAllowDeleted(options.manifest, exportOptions.allowDeleted),
    );
    const prepared = await options.prepareExport(exportOptions);
    const language = exportOptions.language ?? "en";
    await ensureAppLanguagePack(language);
    const columns = normalizeExportColumns(localizeTransferColumns(prepared.columns, language));
    const extractCell = options.extractCell;
    if (!extractCell) {
      throw new Error('Format "xlsx" requires extractCell to be defined in options.');
    }
    const rawFilename = exportOptions.filename?.trim() || options.manifest.defaultExportFilename;
    const filename = resolveFormatFilename(rawFilename, ".xlsx");
    return yield* generateXlsxStreamChunks({
      rowBatches: iterateExportRows(normalized, prepared, exportOptions),
      columns,
      filename,
      extractCell,
      onProgress: exportOptions.onProgress,
    });
  }

  async function* generateStreamChunks(
    query: TQuery,
    exportOptions: ModuleExportOptions & { columns?: TCol[] },
  ): AsyncGenerator<string | Uint8Array, { count: number; filename: string }, undefined> {
    const format = exportOptions.format ?? "csv";
    if (format === "json") return yield* generateJsonFormatStreamChunks(query, exportOptions);
    if (format === "xlsx") return yield* generateXlsxFormatStreamChunks(query, exportOptions);
    return yield* generateCsvFormatStreamChunks(query, exportOptions);
  }

  function streamExport(query: TQuery, exportOptions: ModuleExportOptions & { columns?: TCol[] }) {
    return streamExportFromGenerator(generateStreamChunks(query, exportOptions));
  }

  async function loadAllExportRows(
    query: TQuery,
    exportOptions: ModuleExportOptions & { columns?: TCol[] },
  ): Promise<TRow[]> {
    const normalized = options.normalizeQuery(
      query,
      effectiveAllowDeleted(options.manifest, exportOptions.allowDeleted),
    );
    const includeIds = normalized.includeIds?.map(String).filter(Boolean);
    const allRows: TRow[] = [];

    if (includeIds && includeIds.length > 0) {
      if (includeIds.length > MAX_MATERIALIZED_EXPORT_ROWS) {
        throw tooManyMaterializedRowsError(MAX_MATERIALIZED_EXPORT_ROWS);
      }
      const batchSize = options.manifest.exportChunkSize;
      for (let i = 0; i < includeIds.length; i += batchSize) {
        const slice = includeIds.slice(i, i + batchSize);
        const chunk = await (options.loadByIdsWithQuery
          ? options.loadByIdsWithQuery(slice, normalized)
          : options.loadByIds(slice));
        allRows.push(...chunk);
      }
    } else {
      let page = 1;
      let cursor: string | undefined;
      for (;;) {
        const pageResult = await options.loadPage(normalized, page, 250, cursor);
        if (pageResult.hasMore && pageResult.rows.length === 0) {
          throw new Error(
            `Export pager reported hasMore=true with zero rows on page ${page}; ` +
              "refusing to loop forever. Return hasMore=false or the next rows.",
          );
        }
        allRows.push(...(pageResult.rows as TRow[]));
        if (allRows.length > MAX_MATERIALIZED_EXPORT_ROWS)
          throw tooManyMaterializedRowsError(MAX_MATERIALIZED_EXPORT_ROWS);
        if (!pageResult.hasMore) break;
        // Only advance a cursor when the pager emits one; otherwise stay on
        // OFFSET paging so the caller's sort (e.g. contacts by name) is kept and
        // no rows are dropped by an unexpected `ORDER BY id` keyset page.
        cursor = pageResult.nextCursor;
        page += 1;
      }
    }
    return allRows;
  }

  async function buildExport(
    query: TQuery,
    exportOptions: ModuleExportOptions & { columns?: TCol[] },
  ): Promise<ModuleExportResult> {
    const format: ExportFormat = exportOptions.format ?? "csv";

    if (format === "csv") {
      const rawFilename = exportOptions.filename?.trim() || options.manifest.defaultExportFilename;
      const filename = resolveFilename(rawFilename, ".csv");
      const result = await buildCsvExportFromGenerator(
        generateCsvFormatStreamChunks(query, exportOptions),
        filename,
      );
      return {
        content: result.csv,
        csv: result.csv,
        filename: result.filename,
        count: result.count,
        format: "csv",
        contentType: "text/csv; charset=utf-8",
      };
    }

    if (!options.extractCell) {
      throw new Error(`Format "${format}" requires extractCell to be defined in options.`);
    }

    const allRows = await loadAllExportRows(query, exportOptions);
    const prepared = await options.prepareExport(exportOptions);
    await ensureAppLanguagePack(exportOptions.language ?? "en");
    const safeRows = options.sanitizeRows
      ? options.sanitizeRows(allRows, prepared.context)
      : allRows;
    const exportColumns = normalizeExportColumns(
      localizeTransferColumns(prepared.columns, exportOptions.language ?? "en"),
    );
    const serializer = getSerializer(format);
    const rawFilename = exportOptions.filename?.trim() || options.manifest.defaultExportFilename;
    const filename = resolveFilename(rawFilename, serializer.fileExtension);
    const grid = buildExportGrid(safeRows, exportColumns, options.extractCell);

    if (format === "xlsx") {
      const buf = await xlsxSerializer.serializeBufferAsync(grid);
      return {
        content: buf.toString("base64"),
        csv: "",
        filename,
        count: safeRows.length,
        format: "xlsx",
        contentType: serializer.contentType,
      };
    }

    const content = serializer.serialize(grid);
    return {
      content,
      csv: "",
      filename,
      count: safeRows.length,
      format,
      contentType: serializer.contentType,
    };
  }

  return { generateStreamChunks, streamExport, buildExport };
}
