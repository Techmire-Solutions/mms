import type { BackgroundJobRecord, StudentExportColumn, StudentsListQuery } from "@mms/contracts";
import { startServerModuleCsvExport } from "@mms/fe-core/lib/startServerModuleCsvExport";
import type { ModuleExportFileFormat } from "@mms/fe-core/lib/useExportFormatOptions";

export async function startServerStudentsCsvExport(options: {
  query: StudentsListQuery;
  columns: StudentExportColumn[];
  filename: string;
  label: string;
  ids?: Array<string | number>;
  idempotencyKey?: string;
  format?: ModuleExportFileFormat;
}): Promise<BackgroundJobRecord> {
  const excel = options.format === "xlsx";
  return startServerModuleCsvExport({
    // `/export/csv` is CSV-only; Excel goes through the multi-format endpoint.
    path: excel ? "/api/students/export" : "/api/students/export/csv",
    body: {
      query: options.query,
      columns: options.columns,
      filename: options.filename,
      label: options.label,
      ids: options.ids && options.ids.length > 0 ? options.ids : undefined,
      idempotencyKey: options.idempotencyKey,
      ...(excel ? { format: "xlsx" } : {}),
    },
  });
}
