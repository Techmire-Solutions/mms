import type {
  BackgroundJobRecord,
  CsvImportFieldMapping,
  CsvTemplateColumn,
  ImportExistingPolicy,
  ModuleTransferSchema,
} from "@mms/contracts";
import type { ModuleImportPreflightBody } from "./moduleCsvImportPreflight";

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
  /** Rows matching a saved record: skip or update (modules that support the choice). */
  existingPolicy?: ImportExistingPolicy;
}

/** Custom submitter for modules whose import route expects a body other than `{ rows }`. */
export type ModuleCsvImportSubmitRows<TRow = Record<string, unknown>> = (
  rows: TRow[],
  onProgress: (progress: ModuleCsvImportProgress) => void,
  context: ModuleCsvImportAttemptContext,
) => Promise<BackgroundJobRecord>;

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
  /** Custom preflight body per batch (modules whose preflight is not `{ rows }`). */
  preflightBody?: ModuleImportPreflightBody<TRow>;
  /**
   * Default for rows that match a saved record. Setting it enables the skip/update choice;
   * the module's import route must apply `existingPolicy`.
   */
  defaultExistingPolicy?: ImportExistingPolicy;
  onSuccess?: () => void;
}
