import { useCallback, useMemo, useRef, useState } from "react";
import {
  DEFAULT_IMPORT_DUPLICATE_POLICY,
  applyImportDuplicatePolicy,
  localizeImportMappings,
  localizeTemplateColumns,
  type BackgroundJobRecord,
  type ImportDuplicatePolicy,
  type ImportExistingMatch,
  type ImportExistingPolicy,
} from "@mms/contracts";
import { useTranslation } from "@mms/fe-core/i18n";
import { parseModuleCsvImportFile } from "./moduleCsvImportFileParser";
import { runModuleImportPreflight } from "./moduleCsvImportPreflight";
import {
  downloadModuleImportTemplate,
  type ModuleImportTemplateFormat,
} from "./moduleImportTemplateDownload";
import { downloadImportErrorReport } from "./moduleCsvImportFailedRows";
import { submitModuleCsvImport } from "./moduleCsvImportRun";
import type { UseModuleCsvImportActionsOptions } from "./moduleCsvImportTypes";
import type { CsvImportAttempt } from "../lib/csvImportAttemptKey.js";

export type {
  ModuleCsvImportAttemptContext,
  ModuleCsvImportProgress,
  ModuleCsvImportSubmitRows,
  UseModuleCsvImportActionsOptions,
} from "./moduleCsvImportTypes.js";

export function useModuleCsvImportActions<TRow = Record<string, unknown>>(
  options: UseModuleCsvImportActionsOptions<TRow>,
) {
  const { t, language } = useTranslation();
  const { apiPath, schema, submitRows, onSuccess, maxRows, preflightPath, preflightBody } = options;
  const { defaultExistingPolicy } = options;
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
  const [existingPolicy, setExistingPolicy] = useState<ImportExistingPolicy | undefined>(
    defaultExistingPolicy,
  );
  const [existingMatches, setExistingMatches] = useState<ImportExistingMatch[]>([]);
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
    setExistingMatches([]);
    setPreflightUnavailable(null);
    setIsPreflighting(false);
    setDuplicatePolicy(schema?.duplicatePolicy ?? DEFAULT_IMPORT_DUPLICATE_POLICY);
    setExistingPolicy(defaultExistingPolicy);
    fileMetaRef.current = null;
    attemptRef.current = null;
  }, [defaultExistingPolicy, schema?.duplicatePolicy]);

  const handleDownloadTemplate = useCallback(
    (format: ModuleImportTemplateFormat = "xlsx") => {
      void downloadModuleImportTemplate({
        columns: effectiveTemplateColumns,
        moduleId: effectiveModuleId,
        format,
        t,
      });
    },
    [effectiveModuleId, effectiveTemplateColumns, t],
  );

  const handleDownloadFailedRows = useCallback(() => {
    downloadImportErrorReport({
      completedErrors: completedJob ? (completedJob.errors ?? []) : null,
      fileErrors: rowErrors,
      preflightErrors,
      mappings: effectiveMappings,
      schema,
      moduleId: effectiveModuleId,
      parsedRows,
      parsedRowNumbers,
    });
  }, [
    completedJob,
    effectiveMappings,
    effectiveModuleId,
    parsedRowNumbers,
    parsedRows,
    preflightErrors,
    rowErrors,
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
            const preflight = await runModuleImportPreflight({
              path: preflightPath,
              rows: data.rows,
              rowNumbers: data.rowNumbers,
              ...(preflightBody ? { buildBody: preflightBody } : {}),
            });
            if (!isCurrentSelection()) return;
            setPreflightErrors(preflight.errors);
            setExistingMatches(preflight.existingMatches);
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
    [effectiveMappings, maxRows, preflightBody, preflightPath, resetState, schema, submitRows, t],
  );

  const handleStartImport = useCallback(async () => {
    // Rows the preflight rejected do not block the rest: the job reports them as failed.
    if (parsedRows.length === 0 || isImporting || headerErrors.length > 0) return;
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
        ...(existingPolicy ? { existingPolicy } : {}),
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
    submitRows,
    t,
    duplicatePolicy,
    existingPolicy,
    supportsImportPolicy,
  ]);

  // The duplicate-row choice only matters when the file repeats a row (by the module key).
  const hasDuplicateRows = useMemo(
    () =>
      supportsImportPolicy &&
      applyImportDuplicatePolicy({
        rows: parsedRows,
        policy: "skip",
        duplicateKey: schema?.duplicateKey,
      }).duplicates.length > 0,
    [parsedRows, schema?.duplicateKey, supportsImportPolicy],
  );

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
    existingMatches,
    existingPolicy,
    setExistingPolicy: defaultExistingPolicy ? setExistingPolicy : undefined,
    previewColumns: effectiveMappings.map((m) => ({ key: String(m.key), header: m.header })),
    preflightUnavailable,
    isPreflighting,
    rowErrors,
    isImporting,
    progress,
    completedJob,
    duplicatePolicy: supportsImportPolicy ? duplicatePolicy : undefined,
    hasDuplicateRows,
    setDuplicatePolicy: supportsImportPolicy ? setDuplicatePolicy : undefined,
    resetState,
    handleFileSelect,
    handleDownloadTemplate,
    handleDownloadFailedRows,
    handleStartImport,
  };
}
