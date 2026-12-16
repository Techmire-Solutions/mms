/**
 * @file facultyDepartmentTransferSchema.ts
 * @description Standardized, DRY and symmetric SSOT data transfer schema for Faculty Departments.
 */

import { z } from "zod";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../index.js";
import type { FacultyDepartmentCsvRow } from "../../faculty/facultyDepartmentCsvParser.js";
import {
  FACULTY_CATALOG_STATUS_VALUES,
  normalizeFacultyCatalogStatus,
} from "../../faculty/facultyTypes.js";

export const facultyDepartmentTransferSchema: ModuleTransferSchema<FacultyDepartmentCsvRow> =
  createModuleTransferSchema<FacultyDepartmentCsvRow>({
    moduleId: "faculty-departments",
    entityNounPlural: "departments",
    defaultFilename: "faculty-departments_import_template.csv",
    duplicateKey: (row) => row.name?.trim().toLowerCase() || null,
    strictImport: true,
    fields: [
      {
        key: "name",
        label: "Department Name",
        aliases: ["department", "departmentname", "name"],
        required: true,
        sample: "Arabic Language & Literature",
        extract: (d) => d.name || "",
        validate: z.string().trim().min(1).max(255),
        importRequired: true,
      },
      {
        key: "description",
        label: "Description",
        aliases: ["desc", "details"],
        sample: "Quranic Arabic, grammar, and rhetoric",
        extract: (d) => d.description || "",
        validate: z.string().trim().max(2000),
      },
      {
        key: "status",
        label: "Status",
        aliases: ["active", "is_active", "isactive"],
        sample: "active",
        extract: (d) => d.status || "active",
        parse: normalizeFacultyCatalogStatus,
        validate: z.enum(FACULTY_CATALOG_STATUS_VALUES),
      },
    ],
  });

registerModuleTransferSchema(facultyDepartmentTransferSchema);
