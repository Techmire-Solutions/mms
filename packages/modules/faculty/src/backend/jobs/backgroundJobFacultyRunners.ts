import {
  FACULTY_MODULE_MANIFEST,
  type FacultyExportColumn,
  type FacultyImportJobPayload,
} from "@mms/contracts";
import type { FacultyExportQueryInput } from "../services/facultyExportService.js";
import {
  buildFacultyCsvExport,
  generateFacultyCsvStreamChunks,
} from "../services/facultyExportService.js";
import { runFacultyMembersImportJob } from "../use-cases/facultyImportJobUseCases.js";
import {
  runFacultyDepartmentsImportJob,
  runFacultyDesignationsImportJob,
} from "../use-cases/facultyCatalogImportJobUseCases.js";
import {
  buildFacultyDepartmentsCsvExport,
  buildFacultyDesignationsCsvExport,
} from "../services/facultyCatalogExportService.js";
import { registerModuleCsvImportJobRunner } from "@mms/be-core/jobs";
import { registerModuleCsvExportJobRunner } from "../deps.js";

export function registerFacultyBackgroundJobRunners(): void {
  const facultyModuleId = FACULTY_MODULE_MANIFEST.moduleId;

  registerModuleCsvExportJobRunner({
    moduleId: facultyModuleId,
    entityNounPlural: "faculty",
    formats: ["csv", "json", "xlsx"],
    buildExport: (query, options) =>
      buildFacultyCsvExport(query as FacultyExportQueryInput, {
        columns: options.columns as FacultyExportColumn[] | undefined,
        filename: options.filename,
        language: options.language,
        viewerRole: options.viewerRole,
        roleCatalog: options.roleCatalog,
        allowDeleted: options.allowDeleted,
      }),
    generateStreamChunks: (query, options) =>
      generateFacultyCsvStreamChunks(query as FacultyExportQueryInput, {
        columns: options.columns as FacultyExportColumn[] | undefined,
        filename: options.filename,
        language: options.language,
        format: options.format,
        onProgress: options.onProgress,
        viewerRole: options.viewerRole,
        roleCatalog: options.roleCatalog,
        allowDeleted: options.allowDeleted === true,
      }),
  });

  registerModuleCsvImportJobRunner<FacultyImportJobPayload["rows"][number]>({
    moduleId: facultyModuleId,
    entityNounPlural: "faculty",
    importBatch: async (rows, ctx) =>
      runFacultyMembersImportJob(
        { rows, sourceRowOffset: ctx.sourceRowOffset },
        {
          tenant: ctx.tenant,
          userId: ctx.userId,
          updateProgress: ctx.updateProgress,
        },
      ),
  });

  registerModuleCsvExportJobRunner({
    moduleId: "faculty-departments",
    entityNounPlural: "departments",
    buildExport: (query, options, tenant) =>
      buildFacultyDepartmentsCsvExport(
        query,
        { filename: options.filename, language: options.language },
        tenant,
      ),
  });

  registerModuleCsvImportJobRunner({
    moduleId: "faculty-departments",
    entityNounPlural: "departments",
    importBatch: async (rows, ctx) =>
      runFacultyDepartmentsImportJob(
        { rows: rows as Parameters<typeof runFacultyDepartmentsImportJob>[0]["rows"] },
        {
          tenant: ctx.tenant,
          userId: ctx.userId,
          updateProgress: ctx.updateProgress,
        },
      ),
  });

  registerModuleCsvExportJobRunner({
    moduleId: "faculty-designations",
    entityNounPlural: "designations",
    buildExport: (query, options, tenant) =>
      buildFacultyDesignationsCsvExport(
        query,
        { filename: options.filename, language: options.language },
        tenant,
      ),
  });

  registerModuleCsvImportJobRunner({
    moduleId: "faculty-designations",
    entityNounPlural: "designations",
    importBatch: async (rows, ctx) =>
      runFacultyDesignationsImportJob(
        { rows: rows as Parameters<typeof runFacultyDesignationsImportJob>[0]["rows"] },
        {
          tenant: ctx.tenant,
          userId: ctx.userId,
          updateProgress: ctx.updateProgress,
        },
      ),
  });
}
