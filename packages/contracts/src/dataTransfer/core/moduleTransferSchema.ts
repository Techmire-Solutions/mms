/**
 * @file moduleTransferSchema.ts
 * @description Standardized, DRY and symmetric import/export schema factory.
 */

import { z } from "zod";
import type { ExportColumn, ExportSpec, ExportCellExtractor } from "./exportTypes.js";
import type { CsvImportFieldMapping, CsvImportMapResult } from "../../core/csvImportMapper.js";
import {
  DEFAULT_IMPORT_DUPLICATE_POLICY,
  type ImportDuplicatePolicy,
} from "./importDuplicatePolicy.js";
import type { CsvTemplateColumn } from "../../core/csvTemplateGenerator.js";
import type {
  TransferFieldDefinition,
  ModuleTransferConfig,
  TransferFieldMode,
} from "./transferFieldDef.js";
import { isSystemMetadataKey } from "./systemMetadata.js";
import { generateCsvTemplate } from "../../core/csvTemplateGenerator.js";
import { buildExportGrid } from "../export/buildExportGrid.js";
import { csvSerializer } from "../export/serializers/csvSerializer.js";
import { parseCsvRows } from "../../core/csvParserCore.js";
import { mapCsvGridToObjects } from "../../core/csvImportMapper.js";

export interface ModuleTransferSchema<TEntity = Record<string, unknown>, TSettings = unknown> {
  readonly moduleId: string;
  readonly entityNounPlural: string;
  readonly defaultFilename: string;
  readonly fields: readonly TransferFieldDefinition<TEntity>[];
  readonly exportColumns: ExportColumn[];
  readonly extractCell: ExportCellExtractor<TEntity>;
  readonly importMappings: CsvImportFieldMapping<TEntity>[];
  readonly templateColumns: CsvTemplateColumn[];
  /** Shape validator derived from the importable fields (`.passthrough()`). */
  readonly importRowSchema: z.ZodType<Partial<TEntity>>;
  /** Default duplicate-row policy for this module's import requests. */
  readonly duplicatePolicy: ImportDuplicatePolicy;
  /** Module-declared duplicate identity; absent means canonical row equality. */
  readonly duplicateKey?: (row: Partial<TEntity>) => string | null | undefined;
  readonly exportSpec: ExportSpec<TEntity, TSettings>;
  generateTemplate(): string;
  buildGrid(entities: TEntity[], columns?: ExportColumn[]): unknown[][];
  toExportCsv(entities: TEntity[], columns?: ExportColumn[]): string;
  fromImportCsv(csvText: string): CsvImportMapResult<TEntity>;
  mapGrid(grid: string[][]): CsvImportMapResult<TEntity>;
}

function defaultExtract<TEntity>(entity: TEntity, key: string): unknown {
  const record = entity as Record<string, unknown>;
  const customFields =
    record.customFields && typeof record.customFields === "object"
      ? (record.customFields as Record<string, unknown>)
      : undefined;
  const val = record[key] ?? customFields?.[key];
  if (val === undefined || val === null) return "";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (Array.isArray(val)) return val.map(String).filter(Boolean).join("; ");
  if (typeof val === "object") return JSON.stringify(val);
  return val;
}

/**
 * Creates a standardized, DRY, and symmetric data transfer schema for a module.
 * Guaranteed to:
 * 1. Strip internal system metadata (id, created_at, tenant_id, etc.).
 * 2. Ensure exported headers exactly match accepted import column headers.
 * 3. Consolidate column definitions, labels, and parsing rules into a single SSOT.
 */
export function createModuleTransferSchema<TEntity = Record<string, unknown>, TSettings = unknown>(
  config: ModuleTransferConfig<TEntity, TSettings>,
): ModuleTransferSchema<TEntity, TSettings> {
  const {
    moduleId,
    entityNounPlural,
    defaultFilename,
    filterColumns,
    strictImport,
    refineImportRow,
    duplicateKey,
    duplicatePolicy,
    resolveExtraImportHeader,
  } = config;
  // Enforce Field Whitelist: strip any internal system metadata keys from keys & labels.
  const fields = config.fields.filter(
    (f) => !isSystemMetadataKey(f.key) && (!f.label || !isSystemMetadataKey(f.label)),
  );

  const directionOf = (field: TransferFieldDefinition<TEntity>): TransferFieldMode =>
    field.transfer ?? "both";
  const exportFields = fields.filter((field) => directionOf(field) !== "import-only");
  const importFields = fields.filter((field) => directionOf(field) !== "export-only");

  // Derived Export Columns (Human-readable headers)
  const exportColumns: ExportColumn[] = exportFields.map((f) => ({
    id: f.key,
    label: f.label,
  }));

  // Cell Extractor using field-level extract or clean default
  const extractCell: ExportCellExtractor<TEntity> = (entity, columnId) => {
    const field = fields.find((f) => f.key === columnId);
    if (field?.extract) {
      return field.extract(entity);
    }
    return defaultExtract(entity, columnId) as string | number | boolean | null | undefined;
  };

  // Symmetrical Import Mappings: primary header matches export label exactly!
  const importMappings: CsvImportFieldMapping<TEntity>[] = importFields.map((f) => {
    const aliases = new Set<string>();
    // Register the property key and any defined non-metadata aliases
    if (!isSystemMetadataKey(f.key)) aliases.add(f.key);
    if (f.aliases) {
      for (const a of f.aliases) {
        if (!isSystemMetadataKey(a)) aliases.add(a);
      }
    }
    return {
      key: f.key,
      header: f.label,
      aliases: Array.from(aliases),
      required: f.required,
      transform: f.parse,
    };
  });

  // Template Columns
  const templateColumns: CsvTemplateColumn[] = importFields.map((f) => ({
    header: f.label,
    sample: f.sample,
    required: f.required,
    ...(f.format ? { format: f.format } : {}),
  }));

  // One validator per importable field. Optional by default so malformed rows are
  // reported per row; modules with an existing whole-body contract can opt into
  // required fields or strict unknown-key rejection.
  const importShape: Record<string, z.ZodTypeAny> = {};
  for (const field of importFields) {
    const validator = field.validate ?? z.string().trim();
    importShape[field.key] = field.importRequired ? validator : validator.optional();
  }
  const baseImportSchema = z.object(importShape);
  const importObjectSchema = strictImport
    ? baseImportSchema.strict()
    : baseImportSchema.passthrough();
  let importRowSchema = importObjectSchema as z.ZodType<Partial<TEntity>>;
  if (refineImportRow) {
    importRowSchema = importRowSchema.superRefine((row, ctx) => {
      refineImportRow(row as TEntity, (issue) => {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: issue.message,
          path: issue.path ?? [],
        });
      });
    });
  }

  const exportSpec: ExportSpec<TEntity, TSettings> = {
    defaultColumns: exportColumns,
    filterColumns: (cols, settings, viewerRole) =>
      filterColumns ? filterColumns(cols, settings, viewerRole) : cols,
    extractCell,
  };

  const filename = defaultFilename ?? `${moduleId}.csv`;
  const mapOptions = resolveExtraImportHeader
    ? { resolveExtraHeader: resolveExtraImportHeader }
    : {};

  return {
    moduleId,
    entityNounPlural,
    defaultFilename: filename,
    fields,
    exportColumns,
    extractCell,
    importMappings,
    templateColumns,
    importRowSchema,
    duplicatePolicy: duplicatePolicy ?? DEFAULT_IMPORT_DUPLICATE_POLICY,
    ...(duplicateKey ? { duplicateKey } : {}),
    exportSpec,
    generateTemplate: () => generateCsvTemplate(templateColumns),
    buildGrid: (entities, cols) => buildExportGrid(entities, cols ?? exportColumns, extractCell),
    toExportCsv: (entities, cols) => {
      const grid = buildExportGrid(entities, cols ?? exportColumns, extractCell);
      return csvSerializer.serialize(grid);
    },
    fromImportCsv: (csvText) =>
      mapCsvGridToObjects<TEntity>(parseCsvRows(csvText), importMappings, mapOptions),
    mapGrid: (grid) => mapCsvGridToObjects<TEntity>(grid, importMappings, mapOptions),
  };
}
