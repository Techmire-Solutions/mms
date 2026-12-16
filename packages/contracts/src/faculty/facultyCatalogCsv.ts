import type { ExportColumn } from "../dataTransfer/core/exportTypes.js";
import { facultyDepartmentTransferSchema } from "../dataTransfer/schemas/facultyDepartmentTransferSchema.js";
import { facultyDesignationTransferSchema } from "../dataTransfer/schemas/facultyDesignationTransferSchema.js";
import type { FacultyDepartmentEntity } from "./facultyDepartmentTypes.js";
import type { FacultyDesignationDefinition } from "./facultyDesignationTypes.js";

export const FACULTY_DEPARTMENT_CSV_COLUMNS: readonly ExportColumn[] =
  facultyDepartmentTransferSchema.exportColumns;

export const FACULTY_DESIGNATION_CSV_COLUMNS: readonly ExportColumn[] =
  facultyDesignationTransferSchema.exportColumns;

export function buildFacultyDepartmentExportRows(
  departments: FacultyDepartmentEntity[],
  columns?: readonly ExportColumn[],
): string[][] {
  return facultyDepartmentTransferSchema.buildGrid(
    departments.map((department) => ({
      name: department.name,
      description: department.description ?? undefined,
      status: department.status,
    })),
    columns ? [...columns] : undefined,
  ) as string[][];
}

export function buildFacultyDesignationExportRows(
  designations: FacultyDesignationDefinition[],
  columns?: readonly ExportColumn[],
): string[][] {
  const nameById = new Map(designations.map((designation) => [designation.id, designation.name]));
  return facultyDesignationTransferSchema.buildGrid(
    designations.map((designation) => ({
      department: designation.departmentName ?? "",
      name: designation.name,
      parentDesignation:
        designation.parentDesignationName ??
        (designation.parentDesignationId
          ? (nameById.get(designation.parentDesignationId) ?? "")
          : ""),
      status: designation.status,
    })),
    columns ? [...columns] : undefined,
  ) as string[][];
}

export function facultyDepartmentsToCsv(
  departments: FacultyDepartmentEntity[],
  columns?: readonly ExportColumn[],
): string {
  return facultyDepartmentTransferSchema.toExportCsv(
    departments.map((department) => ({
      name: department.name,
      description: department.description ?? undefined,
      status: department.status,
    })),
    columns ? [...columns] : undefined,
  );
}

export function facultyDesignationsToCsv(
  designations: FacultyDesignationDefinition[],
  columns?: readonly ExportColumn[],
): string {
  const nameById = new Map(designations.map((designation) => [designation.id, designation.name]));
  return facultyDesignationTransferSchema.toExportCsv(
    designations.map((designation) => ({
      department: designation.departmentName ?? "",
      name: designation.name,
      parentDesignation:
        designation.parentDesignationName ??
        (designation.parentDesignationId
          ? (nameById.get(designation.parentDesignationId) ?? "")
          : ""),
      status: designation.status,
    })),
    columns ? [...columns] : undefined,
  );
}
