/**
 * @file sessionsExportUtils.ts
 * @description UI-side helpers for the Sessions export column picker.
 *
 * The server's export headers, allowed ids, and cell extraction come from
 * `sessionsTransferSchema`. This file only merges tenant-defined extra columns
 * and applies the Setup field visibility toggles.
 */
import type { SessionsSettings } from "./sessionsModuleSettings.js";

export interface SessionExportColumn {
  id: string;
  label: string;
}

const SESSION_EXPORT_ALWAYS_VISIBLE = new Set(["name", "type", "status", "startDate", "endDate"]);

/** Maps retired Setup preference `list` → Work SSOT `table`. */
export function normalizeSessionsViewLayout(layout?: string): "table" | "cards" {
  if (layout === "cards") return "cards";
  return "table";
}

/** Merges custom fields from tenant settings into the given columns. */
export function mergeCustomSessionExportColumns(
  columns: SessionExportColumn[],
  settings?: SessionsSettings | null,
): SessionExportColumn[] {
  const seen = new Set(columns.map((c) => c.id));
  const result = [...columns];
  const fields = settings?.fields;

  if (fields && typeof fields === "object" && !Array.isArray(fields)) {
    for (const [key, fieldDef] of Object.entries(fields)) {
      if (key && !seen.has(key)) {
        const def = fieldDef as { label?: string; enabled?: boolean } | undefined;
        if (def?.enabled !== false) {
          seen.add(key);
          result.push({ id: key, label: def?.label || key });
        }
      }
    }
  }
  return result;
}

/** Filters export columns by Sessions Setup field toggles. */
export function filterSessionExportColumnsForViewer(
  columns: SessionExportColumn[],
  settings?: SessionsSettings | null,
): SessionExportColumn[] {
  const fields = settings?.fields;
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return columns;

  return columns.filter((column) => {
    if (SESSION_EXPORT_ALWAYS_VISIBLE.has(column.id)) return true;
    const fieldDef = fields[column.id] as { enabled?: boolean } | undefined;
    if (fieldDef && fieldDef.enabled === false) return false;
    return true;
  });
}
