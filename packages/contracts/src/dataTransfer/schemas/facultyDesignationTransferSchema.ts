/**
 * @file facultyDesignationTransferSchema.ts
 * @description Standardized, DRY and symmetric SSOT data transfer schema for Faculty Designations.
 */

import { z } from "zod";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../index.js";
import type { FacultyDesignationCsvRow } from "../../faculty/facultyDesignationCsvParser.js";
import {
  FACULTY_CATALOG_STATUS_VALUES,
  normalizeFacultyCatalogStatus,
} from "../../faculty/facultyTypes.js";

export const facultyDesignationTransferSchema: ModuleTransferSchema<FacultyDesignationCsvRow> =
  createModuleTransferSchema<FacultyDesignationCsvRow>({
    moduleId: "faculty-designations",
    entityNounPlural: "designations",
    defaultFilename: "faculty-designations_import_template.csv",
    duplicateKey: (row) => {
      const department = row.department?.trim().toLowerCase() ?? "";
      const name = row.name?.trim().toLowerCase() ?? "";
      return department && name ? `${department}|${name}` : null;
    },
    strictImport: true,
    fields: [
      {
        key: "department",
        label: "Department",
        aliases: ["department_name", "departmentname"],
        required: true,
        sample: "Islamic Studies",
        extract: (d) => d.department || "",
        validate: z.string().trim().min(1).max(255),
        importRequired: true,
      },
      {
        key: "name",
        label: "Designation Name",
        aliases: ["designation", "name"],
        required: true,
        sample: "Senior Lecturer",
        extract: (d) => d.name || "",
        validate: z.string().trim().min(1).max(150),
        importRequired: true,
      },
      {
        key: "parentDesignation",
        label: "Parent Designation",
        aliases: ["parent_designation", "parent"],
        sample: "Department Chair",
        extract: (d) => d.parentDesignation || "",
        validate: z.string().trim().max(150),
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

registerModuleTransferSchema(facultyDesignationTransferSchema);
