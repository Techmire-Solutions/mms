import {
  facultyTransferSchema,
  type FacultyTransferEntity,
} from "../dataTransfer/schemas/facultyTransferSchema.js";

/** Compatibility alias for the shared faculty transfer row. */
export type FacultyCsvImportRow = Partial<FacultyTransferEntity>;

/** Parse faculty member CSV through the shared faculty transfer schema. */
export function parseFacultyMembersCsv(csvText: string): FacultyCsvImportRow[] {
  return facultyTransferSchema.fromImportCsv(csvText).rows as FacultyCsvImportRow[];
}
