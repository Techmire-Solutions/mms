/**
 * @file studentExportColumns.ts
 * @description Comprehensive export columns registry for Students covering all form tabs.
 */
import type { FieldDefinition, TabDefinition } from "../contacts/contactTypes.js";
import type { StudentsSettings } from "./studentsModuleSettings.js";
import { isStudentSeedFormTab } from "../settings/moduleFieldSetupPersons.js";

export interface StudentExportColumn {
  id: string;
  label: string;
}

/**
 * The standard column catalog lives in `studentsTransferSchema.exportColumns`.
 * This helper only extends a caller-supplied catalog with tenant custom fields
 * and dynamic tabs.
 */

/** Merges custom fields from tenant settings into the given columns. */
export function mergeCustomStudentExportColumns(
  columns: StudentExportColumn[],
  settings?: StudentsSettings | null,
): StudentExportColumn[] {
  const seen = new Set(columns.map((c) => c.id));
  const result = [...columns];

  if (settings?.fields && typeof settings.fields === "object") {
    for (const tabFields of Object.values(settings.fields)) {
      if (!Array.isArray(tabFields)) continue;
      for (const field of tabFields as FieldDefinition[]) {
        if (field?.key && !seen.has(field.key)) {
          seen.add(field.key);
          result.push({
            id: field.key,
            label: field.label || field.key,
          });
        }
      }
    }
  }

  if (Array.isArray(settings?.formTabs)) {
    for (const tab of settings.formTabs as TabDefinition[]) {
      if (tab?.key && !isStudentSeedFormTab(tab.key) && !seen.has(tab.key)) {
        seen.add(tab.key);
        result.push({
          id: tab.key,
          label: tab.label || tab.key,
        });
      }
    }
  }

  return result;
}
