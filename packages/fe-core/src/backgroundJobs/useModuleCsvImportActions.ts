import { useCallback, useMemo, useRef, useState } from "react";
import {
  DEFAULT_IMPORT_DUPLICATE_POLICY,
  generateCsvTemplate,
  localizeImportMappings,
  localizeTemplateColumns,
  type BackgroundJobRecord,
  type CsvImportFieldMapping,
  type CsvTemplateColumn,
  type ImportDuplicatePolicy,
  type ModuleTransferSchema,
} from "@mms/contracts";
import { triggerFileDownload } from "@mms/fe-core/api/download";
import { useTranslation } from "@mms/fe-core/i18n";
import { apiJson } from "@mms/fe-core/api/client";
import {
  mapServerRowToSource,
  parseModuleCsvImportFile,
  FILE_SOURCE_ROW_OFFSET,
} from "./moduleCsvImportFileParser";
import { buildFailedRowsCsv } from "./moduleCsvImportFailedRows";
import { submitModuleCsvImport } from "./moduleCsvImportRun";
import type { ModuleCsvImportSubmitRows } from "./moduleCsvImportTypes";
import type { CsvImportAttempt } from "../lib/csvImportAttemptKey.js";

export type {
  ModuleCsvImportAttemptContext,
  ModuleCsvImportProgress,
  ModuleCsvImportSubmitRows,
} from "./moduleCsvImportTypes.js";

export interface UseModuleCsvImportActionsOptions<TRow = Record<string, unknown>> {
  apiPath: string;
  moduleId?: string;
  schema?: ModuleTransferSchema<TRow>;
  mappings?: CsvImportFieldMapping<TRow>[];
  templateColumns?: CsvTemplateColumn[];
  defaultLabel?: string;
  submitRows?: ModuleCsvImportSubmitRows<TRow>;
  maxRows?: number;
  /** Optional server pre-flight endpoint (body `{ rows, sourceRowOffset }`) that blocks the enqueue. */
  preflightPath?: string;
  /**
   * Send source-row numbers and the duplicate policy to the shared import route. Defaults
   * to true for schema-backed imports; custom import bodies (for example exam marks) opt out.
   */
  supportsImportPolicy?: boolean;
  onSuccess?: () => void;
}

export function useModuleCsvImportActions<TRow = Record<string, unknown>>(
  options: UseModuleCsvImportActionsOptions<TRow>,
) {
  const { t, language } = useTranslation();
  const { apiPath, schema, submitRows, onSuccess, maxRows, preflightPath } = options;
  const supportsImportPolicy =
    options.supportsImportPolicy !== false && Boolean(schema) && !submitRows;
  const effectiveModuleId = schema?.moduleId ?? options.moduleId ?? "module";
  const effectiveMappings = useMemo(
    () => localizeImportMappings(schema?.importMappings ?? options.mappings ?? [], language),
    [schema?.importMappings, options.mappings, language],
  );
  const effectiveTemplateColumns = useMemo(
    () =>
      localizeTemplateColumns(schema?.templateColumns ?? options.templateColumns ?? [], language),
    [schema?.templateColumns, options.templateColumns, language],
  );
  const defaultLabel =
    options.defaultLabel ||
    (schema ? `Importing ${schema.entityNounPlural}` : `Importing ${effectiveModuleId}`);
  const [isOpen, setIsOpen] = useState(false);
  const [duplicatePolicy, setDuplicatePolicy] = useState<ImportDuplicatePolicy>(
    schema?.duplicatePolicy ?? DEFAULT_IMPORT_DUPLICATE_POLICY,
  );
  const [fileName, setFileName] = useState("");
  const [parsedRows, setParsedRows] = useState<TRow[]>([]);
  const [parsedRowNumbers, setParsedRowNumbers] = useState<number[]>([]);
  const [missingHeaders, setMissingHeaders] = useState<string[]>([]);
  const [headerErrors, setHeaderErrors] = useState<string[]>([]);
  const [unexpectedHeaders, setUnexpectedHeaders] = useState<string[]>([]);
  const [fileWarnings, setFileWarnings] = useState<string[]>([]);
  const [rowErrors, setRowErrors] = useState<Array<{ row: number; error: string }>>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [completedJob, setCompletedJob] = useState<BackgroundJobRecord | null>(null);
  const [preflightErrors, setPreflightErrors] = useState<Array<{ row: number; reason: string }>>(
    [],
  );
  const [isPreflighting, setIsPreflighting] = useState(false);
  const [preflightUnavailable, setPreflightUnavailable] = useState<string | null>(null);
  // Monotonic selection token: reading/preflight are async, so a slow read of a previously
  // selected file must not overwrite the rows of a newer selection that resolved first.
  const selectionTokenRef = useRef(0);
  const fileMetaRef = useRef<{ name: string; size: number; lastModified: number } | null>(null);
  const attemptRef = useRef<CsvImportAttempt | null>(null);

  const resetState = useCallback(() => {
    setFileName("");
    setParsedRows([]);
    setParsedRowNumbers([]);
    setMissingHeaders([]);
    setHeaderErrors([]);
    setUnexpectedHeaders([]);
    setFileWarnings([]);
    setRowErrors([]);
    setIsImporting(false);
    setProgress(null);
    setCompletedJob(null);
    setPreflightErrors([]);
    setPreflightUnavailable(null);
    setIsPreflighting(false);
    setDuplicatePolicy(schema?.duplicatePolicy ?? DEFAULT_IMPORT_DUPLICATE_POLICY);
    fileMetaRef.current = null;
    attemptRef.current = null;
  }, [schema?.duplicatePolicy]);

  const handleDownloadTemplate = useCallback(() => {
    const csvContent = generateCsvTemplate(effectiveTemplateColumns);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const filename = schema?.defaultFilename ?? `${effectiveModuleId}_import_template.csv`;
    triggerFileDownload(blob, filename);
  }, [effectiveModuleId, effectiveTemplateColumns, schema?.defaultFilename]);

  const handleDownloadFailedRows = useCallback(() => {
    const issues = completedJob?.errors;
    if (!issues || issues.length === 0) return;
    const payload = buildFailedRowsCsv({
      errors: issues,
      mappings: effectiveMappings,
      schema,
      moduleId: effectiveModuleId,
      parsedRows,
      parsedRowNumbers,
    });
    if (!payload) return;
    triggerFileDownload(
      new Blob([payload.csvContent], { type: "text/csv;charset=utf-8;" }),
      payload.filename,
    );
  }, [
    completedJob?.errors,
    effectiveMappings,
    effectiveModuleId,
    parsedRowNumbers,
    parsedRows,
    schema,
  ]);

  const handleFileSelect = useCallback(
    async (file: File) => {
      selectionTokenRef.current += 1;
      const token = selectionTokenRef.current;
      resetState();
      setFileName(file.name);
      fileMetaRef.current = {
        name: file.name,
        size: file.size,
        lastModified: typeof file.lastModified === "number" ? file.lastModified : 0,
      };
      // Guard before reading: a multi-MB/100k-row CSV is parsed synchronously on the main
      // thread and would freeze the tab, only to be rejected by the 500-row server cap.
      const effectiveMaxRows = maxRows ?? (submitRows ? 10_000 : 500);
      const isCurrentSelection = (): boolean => selectionTokenRef.current === token;
      try {
        const result = await parseModuleCsvImportFile({
          file,
          schema,
          mappings: effectiveMappings,
          maxRows: effectiveMaxRows,
          t,
        });
        if (!isCurrentSelection()) return;
        if (!result.ok) {
          setFileWarnings(result.fileWarnings ?? []);
          setRowErrors(result.rowErrors);
          return;
        }
        const data = result.data;
        setFileWarnings(data.fileWarnings);
        setMissingHeaders(data.missingHeaders);
        setHeaderErrors(data.headerErrors);
        setUnexpectedHeaders(data.unexpectedHeaders);
        setParsedRowNumbers(data.rowNumbers);
        setRowErrors(data.rowErrors);
        setParsedRows(data.rows);
        if (preflightPath && data.rows.length > 0) {
          setIsPreflighting(true);
          try {
            const preflight = await apiJson<{ errors?: Array<{ row: number; reason: string }> }>(
              preflightPath,
              {
                method: "POST",
                body: JSON.stringify({
                  rows: data.rows,
                  sourceRowOffset: FILE_SOURCE_ROW_OFFSET,
                }),
              },
            );
            if (!isCurrentSelection()) return;
            setPreflightErrors(
              (preflight.errors ?? []).map((issue) => ({
                ...issue,
                row: mapServerRowToSource(issue.row, data.rowNumbers, FILE_SOURCE_ROW_OFFSET),
              })),
            );
          } catch {
            if (!isCurrentSelection()) return;
            // A preflight outage must not lose the parsed file: the job still validates rows.
            setPreflightUnavailable(t("module.import.preflightFailed"));
          } finally {
            if (isCurrentSelection()) setIsPreflighting(false);
          }
        }
      } catch (err) {
        if (!isCurrentSelection()) return;
        const msg = err instanceof Error ? err.message : String(err);
        setRowErrors([{ row: 0, error: `${t("module.import.failed")}: ${msg}` }]);
      }
    },
    [effectiveMappings, maxRows, preflightPath, resetState, schema, submitRows, t],
  );

  const handleStartImport = useCallback(async () => {
    if (
      parsedRows.length === 0 ||
      isImporting ||
      preflightErrors.length > 0 ||
      headerErrors.length > 0
    ) {
      return;
    }
    setIsImporting(true);
    setProgress({ current: 0, total: parsedRows.length });
    try {
      await submitModuleCsvImport({
        apiPath,
        defaultLabel,
        effectiveModuleId,
        submitRows,
        parsedRows,
        parsedRowNumbers,
        fileMeta: fileMetaRef.current,
        duplicatePolicy,
        supportsImportPolicy,
        attemptRef,
        t,
        onSuccess,
        setProgress,
        setCompletedJob: (job) => setCompletedJob(job),
      });
    } finally {
      setIsImporting(false);
    }
  }, [
    apiPath,
    defaultLabel,
    effectiveModuleId,
    headerErrors.length,
    isImporting,
    onSuccess,
    parsedRowNumbers,
    parsedRows,
    preflightErrors.length,
    submitRows,
    t,
    duplicatePolicy,
    supportsImportPolicy,
  ]);

  return {
    isOpen,
    setIsOpen,
    fileName,
    parsedRows,
    parsedRowNumbers,
    missingHeaders,
    headerErrors,
    unexpectedHeaders,
    fileWarnings,
    preflightErrors,
    preflightUnavailable,
    isPreflighting,
    rowErrors,
    isImporting,
    progress,
    completedJob,
    duplicatePolicy: supportsImportPolicy ? duplicatePolicy : undefined,
    setDuplicatePolicy: supportsImportPolicy ? setDuplicatePolicy : undefined,
    resetState,
    handleFileSelect,
    handleDownloadTemplate,
    handleDownloadFailedRows,
    handleStartImport,
  };
}
