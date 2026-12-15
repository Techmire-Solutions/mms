import {
  resolveStudentsFieldConfigSnapshot,
  sanitizeStudentForViewer as sanitizeStudentRecord,
  sanitizeStudentsForViewer as sanitizeStudentRecords,
  type Student,
  type StudentClearanceOptions,
} from "@mms/contracts";
import { loadStudentFieldConfig } from "./studentConfigService.js";

/** Strips student properties the viewer role cannot read (field-config + viewer role + PII clearance). */
export async function sanitizeStudentForViewer(
  student: Student,
  viewerRole: string,
  clearance?: StudentClearanceOptions,
): Promise<Student> {
  return sanitizeStudentRecord(
    student,
    viewerRole,
    resolveStudentsFieldConfigSnapshot(await loadStudentFieldConfig()),
    clearance,
  );
}

export async function sanitizeStudentsForViewer(
  students: Student[],
  viewerRole: string,
  clearance?: StudentClearanceOptions,
): Promise<Student[]> {
  return sanitizeStudentRecords(
    students,
    viewerRole,
    resolveStudentsFieldConfigSnapshot(await loadStudentFieldConfig()),
    clearance,
  );
}
