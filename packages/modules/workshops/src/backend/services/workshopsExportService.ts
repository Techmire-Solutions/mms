/**
 * @file workshopsExportService.ts
 * @description Workshops (events) CSV export, wired to the shared data-transfer schema SSOT.
 */
import {
  buildTenantExportFilename,
  ensureAppLanguagePack,
  localizeTransferColumns,
  resolveTransferColumns,
  workshopsTransferSchema,
  type WorkshopEvent,
} from "@mms/contracts";
import { throwIfBackgroundJobAborted } from "@mms/be-core/jobs/backgroundJobAbort";
import { workshopsRepository } from "../repository/workshopsRepositoryAdapter.js";

export type WorkshopsExportQuery = Record<string, unknown>;

export type WorkshopsExportOptions = {
  columns?: unknown;
  filename?: string;
  language?: string;
  viewerRole: string;
  allowDeleted?: boolean;
};

/**
 * Buffered CSV export for workshop events. Paged through `listWorkshopsPage` so the whole
 * result set is never held twice; the grid is produced by the `workshopsTransferSchema` SSOT
 * (field whitelist + header symmetry enforced at the root generation layer).
 */
export async function buildWorkshopsCsvExport(
  query: WorkshopsExportQuery,
  options: WorkshopsExportOptions,
  tenant?: string,
  signal?: AbortSignal,
): Promise<{ csv: string; filename: string; count: number }> {
  const requestedIds = Array.isArray(options.columns)
    ? (options.columns as Array<{ id?: unknown }>)
        .map((column) => column?.id)
        .filter((id): id is string => typeof id === "string" && Boolean(id))
    : undefined;
  await ensureAppLanguagePack(options.language ?? "en");
  const columns = localizeTransferColumns(
    resolveTransferColumns(workshopsTransferSchema.exportColumns, requestedIds),
    options.language ?? "en",
  );

  const all: WorkshopEvent[] = [];
  let page = 1;
  for (;;) {
    throwIfBackgroundJobAborted(signal);
    const result = await workshopsRepository.listWorkshopsPage(tenant ?? "", {
      page,
      limit: 500,
      search: typeof query.search === "string" ? query.search : "",
      sortField: typeof query.sortField === "string" ? query.sortField : "startDate",
      sortDir: query.sortDir === "asc" ? "asc" : "desc",
      includeDeleted: options.allowDeleted === true,
    });
    all.push(...result.workshops);
    if (!result.hasMore) break;
    page += 1;
  }

  const csv = workshopsTransferSchema.toExportCsv(all, columns);
  const rawFilename = options.filename?.trim() || "workshops.csv";
  const filename = buildTenantExportFilename(tenant ?? "", rawFilename);
  return {
    csv,
    filename: filename.toLowerCase().endsWith(".csv") ? filename : `${filename}.csv`,
    count: all.length,
  };
}
