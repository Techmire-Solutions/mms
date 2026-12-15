/**
 * @file facultyExportColumns.ts
 * @description UI-side helpers for the Faculty export column picker.
 *
 * The server's standard export catalog now comes from `facultyTransferSchema`.
 * This file only merges tenant-defined custom fields and dynamic tabs into the
 * caller's catalog.
 */
import type { FieldDefinition, TabDefinition } from "../contacts/contactTypes.js";
import type { FacultySettings } from "./facultyModuleSettings.js";
import { isFacultySeedFormTab } from "../settings/moduleFieldSetupFaculty.js";

export interface FacultyExportColumn {
  id: string;
  label: string;
}

/** Merges custom fields from tenant settings into the given columns. */
export function mergeCustomFacultyExportColumns(
  columns: FacultyExportColumn[],
  settings?: FacultySettings | null,
): FacultyExportColumn[] {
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
      if (tab?.key && !isFacultySeedFormTab(tab.key) && !seen.has(tab.key)) {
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
