import { facultyDepartmentTransferSchema } from "../dataTransfer/schemas/facultyDepartmentTransferSchema.js";
import type { FacultyCatalogStatus } from "./facultyTypes.js";

export interface FacultyDepartmentCsvRow {
  name: string;
  description?: string;
  status: FacultyCatalogStatus;
}

export { parseFacultyCatalogStatus } from "./facultyStatusTypes.js";

/** Parse departments CSV through the shared department transfer schema. */
export function parseFacultyDepartmentsCsv(csvText: string): FacultyDepartmentCsvRow[] {
  return facultyDepartmentTransferSchema.fromImportCsv(csvText).rows.map((row) => ({
    name: row.name ?? "",
    ...(row.description ? { description: row.description } : {}),
    status: (row.status ?? "active") as FacultyCatalogStatus,
  }));
}
