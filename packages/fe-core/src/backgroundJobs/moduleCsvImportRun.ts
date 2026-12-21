import { startServerModuleCsvImport } from "@mms/fe-core/backgroundJobs/startServerModuleCsvImport";
import { notify } from "@mms/fe-core/notify";
import type {
  BackgroundJobRecord,
  ImportDuplicatePolicy,
  ImportExistingPolicy,
} from "@mms/contracts";
import {
  csvImportAttemptSignature,
  nextCsvImportAttempt,
  type CsvImportAttempt,
} from "../lib/csvImportAttemptKey.js";
import type { TranslationFunction } from "../i18n/types.js";
import { BackgroundJobCancelledError, BackgroundJobTimeoutError } from "./pollBackgroundJob";
import { FILE_SOURCE_ROW_OFFSET, mapServerRowToSource } from "./moduleCsvImportFileParser";
import type { ModuleCsvImportSubmitRows } from "./moduleCsvImportTypes";

/** Enqueues an import (or calls a custom submitter) and reports its terminal outcome. */
export async function submitModuleCsvImport<TRow>(options: {
  apiPath: string;
  defaultLabel: string;
  effectiveModuleId: string;
  submitRows?: ModuleCsvImportSubmitRows<TRow>;
  parsedRows: TRow[];
  parsedRowNumbers: number[];
  duplicatePolicy: ImportDuplicatePolicy;
  supportsImportPolicy: boolean;
  /** Set only for modules that match rows to saved records. */
  existingPolicy?: ImportExistingPolicy;
  fileMeta: { name: string; size: number; lastModified: number } | null;
  attemptRef: { current: CsvImportAttempt | null };
  t: TranslationFunction;
  onSuccess?: () => void;
  setProgress: (progress: { current: number; total: number }) => void;
  setCompletedJob: (job: BackgroundJobRecord) => void;
}): Promise<void> {
  const {
    apiPath,
    defaultLabel,
    effectiveModuleId,
    submitRows,
    parsedRows,
    parsedRowNumbers,
    fileMeta,
    duplicatePolicy,
    supportsImportPolicy,
    existingPolicy,
    attemptRef,
    t,
    onSuccess,
    setProgress,
    setCompletedJob,
  } = options;

  const signature = csvImportAttemptSignature(effectiveModuleId, {
    apiPath: existingPolicy ? `${apiPath}#${existingPolicy}` : apiPath,
    file: fileMeta,
    rows: parsedRows,
    sourceRowOffset: FILE_SOURCE_ROW_OFFSET,
  });
  const attempt = nextCsvImportAttempt(attemptRef.current, signature);
  attemptRef.current = attempt;

  try {
    const job = submitRows
      ? await submitRows(parsedRows, (nextProgress) => setProgress(nextProgress), {
          idempotencyKey: attempt.key,
          sourceRowOffset: FILE_SOURCE_ROW_OFFSET,
          sourceRowNumbers: parsedRowNumbers,
          ...(existingPolicy ? { existingPolicy } : {}),
        })
      : await startServerModuleCsvImport({
          path: apiPath,
          body: {
            rows: parsedRows,
            label: defaultLabel,
            idempotencyKey: attempt.key,
            sourceRowOffset: FILE_SOURCE_ROW_OFFSET,
            ...(supportsImportPolicy ? { rowNumbers: parsedRowNumbers, duplicatePolicy } : {}),
            ...(existingPolicy ? { existingPolicy } : {}),
          },
          onProgress: (updatedJob) => {
            if (updatedJob.progress) {
              setProgress(updatedJob.progress);
            }
          },
        });

    // The completed panel owns the outcome feedback (label + counts); a success
    // toast would duplicate it now that the dialog stays open (S-01).
    attemptRef.current = null;
    // The shared route receives the exact source rows and remaps worker errors itself. Only
    // legacy/custom bodies still need the client-side mapping back through the file parser.
    const needsClientRowMap = !submitRows && !supportsImportPolicy;
    setCompletedJob(
      needsClientRowMap && job.errors?.length
        ? {
            ...job,
            errors: job.errors.map((issue) => ({
              ...issue,
              row: mapServerRowToSource(issue.row, parsedRowNumbers, FILE_SOURCE_ROW_OFFSET),
            })),
          }
        : job,
    );
    onSuccess?.();
  } catch (err) {
    if (err instanceof BackgroundJobTimeoutError) {
      // The POST may have landed; keep the attempt key so a retry dedupes onto the same job.
      notify.info(t("module.import.stillRunning"));
      return;
    }
    if (err instanceof BackgroundJobCancelledError) {
      attemptRef.current = null;
      notify.info(t("backgroundJobs.cancelled"));
      return;
    }
    // Definite failure: rotate the key so a retry starts a genuinely new import.
    attemptRef.current = null;
    const msg = err instanceof Error ? err.message : String(err);
    notify.error(t("module.import.failed"), msg ? { description: msg } : undefined);
  }
}
