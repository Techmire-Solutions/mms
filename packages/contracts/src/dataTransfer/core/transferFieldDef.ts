/**
 * @file transferFieldDef.ts
 * @description Single-source-of-truth (SSOT) field definition for module import/export.
 */

import type { z } from "zod";
import type { ImportDuplicatePolicy } from "./importDuplicatePolicy.js";
import type { ExportColumn } from "./exportTypes.js";
import type { CsvImportFieldMapping } from "../../core/csvImportMapper.js";
import type { CsvTemplateColumn } from "../../core/csvTemplateGenerator.js";

/** Which transfer directions a field participates in. Defaults to `both`. */
export type TransferFieldMode = "both" | "export-only" | "import-only";

/** One cross-field import issue contributed by a module manifest refiner. */
export interface TransferRowRefinementIssue {
  message: string;
  path?: (string | number)[];
}

/**
 * Optional cross-field refinement that needs access to the whole parsed row
 * (e.g. "student id or student name must be present"). Shape-only checks stay
 * on individual field validators.
 */
export type TransferRowRefiner<TEntity> = (
  row: TEntity,
  addIssue: (issue: TransferRowRefinementIssue) => void,
) => void;

/**
 * Definition of a single data-transfer field.
 * Combines column labeling, export extraction, import parsing, and template metadata.
 *
 * @template TEntity The module domain or form entity type.
 */
export interface TransferFieldDefinition<TEntity = Record<string, unknown>> {
  /**
   * The property key on the entity or form model (e.g., 'firstName', 'gender', 'dob').
   * Must not be an internal system metadata key.
   */
  key: (keyof TEntity & string) | string;

  /**
   * The primary human-readable column header used in export and expected in import.
   * E.g., 'First Name', 'Gender', 'Date of Birth'.
   */
  label: string;

  /**
   * Alternative header strings accepted upon import (e.g. legacy headers, camelCase, snake_case).
   * Note: The entity `key` itself is automatically registered as a fallback alias.
   */
  aliases?: string[];

  /**
   * Optional sibling field keys whose non-empty values synthesize this field on import when its
   * own column is absent (e.g. deriving `name` from `firstName` + `lastName`).
   */
  fallbackKeys?: string[];

  /**
   * Whether this field is required when importing a row.
   */
  required?: boolean;

  /**
   * Sample value for template CSV generation.
   */
  sample?: string | number;

  /**
   * Accepted value format shown in the import template's instructions sheet
   * (e.g. `YYYY-MM-DD`, `male or female`). Plain English; omit for free text.
   */
  format?: string;

  /**
   * Custom cell extractor for export.
   * If omitted, defaults to accessing `entity[key]` with null/undefined formatted cleanly.
   */
  extract?: (entity: TEntity) => string | number | boolean | null | undefined;

  /**
   * Custom value parser / transformer for import.
   * If omitted, defaults to trimmed string value.
   */
  parse?: (rawValue: string) => unknown;

  /**
   * Shape validator for one imported cell after `parse` has run. The factory
   * derives the module import-row schema from these field validators, so the
   * export/import field catalog and the backend validator cannot drift apart.
   * Business rules (cross-field checks, uniqueness, authorization) stay in the
   * module's use cases.
   */
  validate?: z.ZodTypeAny;

  /**
   * Keep this field required in the derived import-row schema. By default the
   * factory makes every field optional so a bad row is reported per-row by the
   * import pipeline instead of rejecting the whole file. Set this when the API
   * contract has always rejected the whole body for a missing field.
   */
  importRequired?: boolean;

  /**
   * Which transfer directions include this field. Defaults to `both`.
   * Use `export-only` for computed columns (e.g. a combined display value) and
   * `import-only` for input-only keys that are not part of the exported row.
   */
  transfer?: TransferFieldMode;
}

/**
 * Configuration options for creating a module data transfer schema.
 */
export interface ModuleTransferConfig<TEntity = Record<string, unknown>, TSettings = unknown> {
  /** Unique module identifier (e.g., 'contacts', 'students'). */
  moduleId: string;
  /** Human-readable entity noun in plural form (e.g., 'contacts', 'students'). */
  entityNounPlural: string;
  /**
   * Whitelist of form fields for import and export.
   * Any system metadata keys are automatically stripped.
   */
  fields: readonly TransferFieldDefinition<TEntity>[];
  /**
   * Optional default filename for CSV export (defaults to `${moduleId}.csv`).
   */
  defaultFilename?: string;
  /**
   * Optional custom column visibility filter based on user role or tenant settings.
   */
  filterColumns?: (
    columns: ExportColumn[],
    settings: TSettings | null | undefined,
    viewerRole: string,
  ) => ExportColumn[];
  /** Reject unknown row keys instead of the default passthrough behaviour. */
  strictImport?: boolean;
  /** Optional whole-row refinement for cross-field import constraints. */
  refineImportRow?: TransferRowRefiner<TEntity>;
  /**
   * Identity used to detect repeated rows within one import request. When omitted, the
   * importer falls back to canonical equality of the validated row. Return null/undefined
   * to exempt a row from duplicate detection.
   */
  duplicateKey?: (row: Partial<TEntity>) => string | null | undefined;
  /**
   * Module default for the duplicate-row policy. A request may override it; `allow`
   * preserves historical behaviour.
   */
  duplicatePolicy?: ImportDuplicatePolicy;
  /**
   * Accepts columns no field claims (for example the detail columns of a module's own full
   * export). Return the row key to copy the column under, `null` to accept it silently, or
   * `undefined` to report it as unrecognized.
   */
  resolveExtraImportHeader?: (rawHeader: string) => string | null | undefined;
}

export type { ExportColumn, CsvImportFieldMapping, CsvTemplateColumn };
