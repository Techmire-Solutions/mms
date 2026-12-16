import { facultyDesignationTransferSchema } from "../dataTransfer/schemas/facultyDesignationTransferSchema.js";
import type { FacultyCatalogStatus } from "./facultyTypes.js";

export interface FacultyDesignationCsvRow {
  /** Department name (matched case-insensitively against the department catalog). */
  department: string;
  name: string;
  /** Parent designation name inside the same import/catalog (optional). */
  parentDesignation?: string;
  status: FacultyCatalogStatus;
}

/** Parse designations CSV through the shared designation transfer schema. */
export function parseFacultyDesignationsCsv(csvText: string): FacultyDesignationCsvRow[] {
  return facultyDesignationTransferSchema.fromImportCsv(csvText).rows.map((row) => ({
    department: row.department ?? "",
    name: row.name ?? "",
    ...(row.parentDesignation ? { parentDesignation: row.parentDesignation } : {}),
    status: (row.status ?? "active") as FacultyCatalogStatus,
  }));
}
