import type { BackgroundJobRecord } from "@mms/contracts";

export interface ModuleCsvImportProgress {
  current: number;
  total: number;
}

/** Attempt metadata handed to custom submitRows implementations (for example Contacts batching). */
export interface ModuleCsvImportAttemptContext {
  idempotencyKey: string;
  /** Header rows before the first data row (1 for a file with a header). */
  sourceRowOffset: number;
  /** Source-file row numbers parallel to the rows being submitted. */
  sourceRowNumbers: number[];
}

/** Custom submitter for modules whose import route expects a body other than `{ rows }`. */
export type ModuleCsvImportSubmitRows<TRow = Record<string, unknown>> = (
  rows: TRow[],
  onProgress: (progress: ModuleCsvImportProgress) => void,
  context: ModuleCsvImportAttemptContext,
) => Promise<BackgroundJobRecord>;
