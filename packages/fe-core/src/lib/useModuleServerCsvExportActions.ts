import { useCallback, useMemo, useRef, useState } from "react";
import {
  buildTenantExportFilename,
  isSystemMetadataKey,
  type BackgroundJobRecord,
} from "@mms/contracts";
import { useOptionalTenant } from "../tenant/index.js";
import { downloadBackgroundJobArtifact } from "../backgroundJobs/api.js";
import {
  csvExportAttemptSignature,
  nextCsvExportAttempt,
  type CsvExportAttempt,
} from "./csvExportAttemptKey.js";
import { BackgroundJobCancelledError, BackgroundJobTimeoutError } from "../backgroundJobs/index.js";
import { notify } from "../notify.js";
import { safeAudit } from "./safeAudit.js";
import type { ModuleExportFileFormat } from "./useExportFormatOptions.js";

export type ModuleCsvExportAuditScope = "all" | "filtered" | "selection";

export interface ModuleServerCsvExportColumn {
  id: string;
  label: string;
}

export interface UseModuleServerCsvExportActionsOptions<
  TColumn extends ModuleServerCsvExportColumn = ModuleServerCsvExportColumn,
  TQuery = Record<string, unknown>,
> {
  canExport: boolean;
  /** When true (trash / archived view), export handlers no-op. */
  trashMode: boolean;
  selectedIds: Array<string | number>;
  columns: TColumn[];
  filename: string;
  /** Job label — also the copy shown when a queue-wait exceeds the poll budget. */
  label: string;
  successMessage: string;
  auditScope: string;
  filteredErrorScope: string;
  selectionErrorScope: string;
  /**
   * Whether the directory has an applied filter. Drives the audit scope of a
   * whole-directory export: `filtered` when narrowed, `all` when unfiltered.
   */
  hasActiveFilters?: boolean;
  buildFilteredQuery: () => TQuery;
  startExport: (options: {
    query: TQuery;
    columns: ModuleServerCsvExportColumn[];
    filename: string;
    label: string;
    ids?: Array<string | number>;
    idempotencyKey?: string;
    /** File format; omitted means CSV. */
    format?: ModuleExportFileFormat;
  }) => Promise<BackgroundJobRecord>;
  /**
   * Legacy client-reported export audit. Omit when the module's queue path
   * already writes an authoritative audit row (contacts) so the caller cannot
   * forge count/scope (C-09).
   */
  logExportAudit?: {
    mutateAsync: (payload: { count: number; scope: ModuleCsvExportAuditScope }) => Promise<unknown>;
  };
  onError: (err: unknown, scope: string) => void;
  tenantName?: string;
}

const MISSING_EXPORT_ARTIFACT = "Export file not found or expired";

/** The finished job carries no file (as opposed to a server 404, which names its own step). */
function missingExportArtifact(job: BackgroundJobRecord): Error {
  return new Error(`${MISSING_EXPORT_ARTIFACT} (code: no-download; job ${job.status})`);
}

function isMissingExportArtifact(error: unknown): boolean {
  return error instanceof Error && error.message.includes(MISSING_EXPORT_ARTIFACT);
}

/** `school_contacts.csv` → `school_contacts.xlsx` for an Excel export. */
function filenameForFormat(filename: string, format: ModuleExportFileFormat): string {
  const base = filename.replace(/\.(csv|xlsx)$/i, "");
  return `${base}.${format}`;
}

const sanitizeColumns = (cols: ModuleServerCsvExportColumn[]) =>
  cols
    .filter((c) => !isSystemMetadataKey(c.id) && !isSystemMetadataKey(c.label))
    .map((c) => ({ id: c.id, label: c.label }));

/**
 * Shared filtered + selection server CSV export flow (Contacts / Students / Teachers / Enrollments).
 */
export function useModuleServerCsvExportActions<
  TColumn extends ModuleServerCsvExportColumn = ModuleServerCsvExportColumn,
  TQuery = Record<string, unknown>,
>(options: UseModuleServerCsvExportActionsOptions<TColumn, TQuery>) {
  const {
    canExport,
    trashMode,
    selectedIds,
    columns,
    filename,
    label,
    successMessage,
    auditScope,
    filteredErrorScope,
    selectionErrorScope,
    hasActiveFilters = false,
    buildFilteredQuery,
    startExport,
    logExportAudit,
    onError,
    tenantName,
  } = options;
  const [isExporting, setIsExporting] = useState(false);
  // Synchronous in-flight guard: two fast clicks both saw `isExporting === false` before the
  // re-render and started two downloads of the same file (Chrome's "multiple downloads" prompt).
  const inFlightRef = useRef(false);
  const attemptRef = useRef<CsvExportAttempt | null>(null);

  const optionalTenant = useOptionalTenant();
  const effectiveTenantName =
    tenantName ??
    optionalTenant?.workspace?.madrasaName ??
    optionalTenant?.publicBranding?.madrasaName ??
    optionalTenant?.subdomain ??
    null;
  const resolvedFilename = useMemo(
    () => buildTenantExportFilename(effectiveTenantName, filename),
    [effectiveTenantName, filename],
  );

  const runExport = useCallback(
    async (
      scope: ModuleCsvExportAuditScope,
      errorScope: string,
      buildBody: (attemptKey: string) => Parameters<typeof startExport>[0],
      fallbackCount: number,
      signaturePayload: unknown,
      format: ModuleExportFileFormat,
    ): Promise<void> => {
      const signature = csvExportAttemptSignature(scope, { format, payload: signaturePayload });
      const downloadName = filenameForFormat(resolvedFilename, format);
      const attempt = nextCsvExportAttempt(attemptRef.current, signature);
      attemptRef.current = attempt;

      try {
        let job = await startExport(buildBody(attempt.key));
        try {
          if (job.status !== "completed" || !job.hasDownload) throw missingExportArtifact(job);
          await downloadBackgroundJobArtifact(job.id, downloadName);
        } catch (downloadError) {
          if (!isMissingExportArtifact(downloadError)) throw downloadError;
          // The artifact vanished between completion and download (pruned, expired, or a
          // replayed job). The server cleared the job's download flag, so the same key now
          // re-runs the export once instead of surfacing "not found or expired".
          job = await startExport(buildBody(attempt.key));
          if (job.status !== "completed" || !job.hasDownload) throw missingExportArtifact(job);
          await downloadBackgroundJobArtifact(job.id, downloadName);
        }
        attemptRef.current = null;
        notify.success(successMessage);
        if (logExportAudit) {
          safeAudit(
            logExportAudit.mutateAsync({
              count: job.progress?.total ?? job.progress?.current ?? fallbackCount,
              scope,
            }),
            auditScope,
          );
        }
      } catch (err) {
        if (err instanceof BackgroundJobTimeoutError) {
          // Still running server-side: keep the attempt key so a retry dedupes onto it.
          notify.info(label);
          return;
        }
        if (err instanceof BackgroundJobCancelledError) {
          attemptRef.current = null;
          notify.info(label);
          return;
        }
        // Definite failure — rotate the key so the retry is a new job, not the failed one.
        attemptRef.current = null;
        onError(err, errorScope);
      }
    },
    [auditScope, resolvedFilename, label, logExportAudit, onError, startExport, successMessage],
  );

  const handleExportCSV = async (format: ModuleExportFileFormat = "csv"): Promise<void> => {
    if (!canExport || trashMode || isExporting || inFlightRef.current) return;
    inFlightRef.current = true;
    const query = buildFilteredQuery();
    setIsExporting(true);
    try {
      await runExport(
        hasActiveFilters ? "filtered" : "all",
        filteredErrorScope,
        (idempotencyKey) => ({
          query,
          columns: sanitizeColumns(columns),
          filename: filenameForFormat(resolvedFilename, format),
          label,
          idempotencyKey,
          ...(format === "csv" ? {} : { format }),
        }),
        0,
        query,
        format,
      );
    } finally {
      inFlightRef.current = false;
      setIsExporting(false);
    }
  };

  const handleBulkExport = async (format: ModuleExportFileFormat = "csv"): Promise<void> => {
    if (!canExport || trashMode || isExporting || inFlightRef.current) return;
    if (selectedIds.length === 0) return;
    inFlightRef.current = true;
    setIsExporting(true);
    try {
      await runExport(
        "selection",
        selectionErrorScope,
        (idempotencyKey) => ({
          query: {} as TQuery,
          columns: sanitizeColumns(columns),
          filename: filenameForFormat(resolvedFilename, format),
          label,
          ids: selectedIds,
          idempotencyKey,
          ...(format === "csv" ? {} : { format }),
        }),
        selectedIds.length,
        selectedIds.map(String),
        format,
      );
    } finally {
      inFlightRef.current = false;
      setIsExporting(false);
    }
  };

  return {
    handleExportCSV,
    handleBulkExport,
    isExporting,
  };
}
