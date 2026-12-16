import {
  buildTenantExportFilename,
  ensureAppLanguagePack,
  facultyDepartmentTransferSchema,
  facultyDepartmentsToCsv,
  facultyDesignationTransferSchema,
  facultyDesignationsToCsv,
  localizeTransferColumns,
  type FacultyDepartmentEntity,
} from "@mms/contracts";
import { getRequestTenant } from "@mms/be-core/http";
import { listFacultyDepartments } from "../repository/db/facultyDepartmentRepository.js";
import { listFacultyDesignations } from "../repository/db/facultyDesignationRepository.js";

function resolveTenant(tenant?: string): string {
  const subdomain = (tenant ?? getRequestTenant() ?? "").trim().toLowerCase();
  if (!subdomain) throw new Error("Tenant context required for faculty catalog export");
  return subdomain;
}

/** Buffered CSV export of all active faculty departments. */
export async function buildFacultyDepartmentsCsvExport(
  _query: Record<string, unknown>,
  options: { filename?: string; language?: string },
  tenant?: string,
): Promise<{ csv: string; filename: string; count: number }> {
  const subdomain = resolveTenant(tenant);
  const rows = await listFacultyDepartments(subdomain, { limit: null });
  const departments = rows as unknown as FacultyDepartmentEntity[];
  const language = options.language ?? "en";
  await ensureAppLanguagePack(language);
  const columns = localizeTransferColumns(facultyDepartmentTransferSchema.exportColumns, language);
  const csv = facultyDepartmentsToCsv(departments, columns);
  const filename = buildTenantExportFilename(
    subdomain,
    options.filename?.trim() || "faculty-departments.csv",
  );
  return { csv, filename, count: departments.length };
}

/** Buffered CSV export of all active faculty designations. */
export async function buildFacultyDesignationsCsvExport(
  _query: Record<string, unknown>,
  options: { filename?: string; language?: string },
  tenant?: string,
): Promise<{ csv: string; filename: string; count: number }> {
  const subdomain = resolveTenant(tenant);
  const designations = await listFacultyDesignations(subdomain, { limit: null });
  const language = options.language ?? "en";
  await ensureAppLanguagePack(language);
  const columns = localizeTransferColumns(facultyDesignationTransferSchema.exportColumns, language);
  const csv = facultyDesignationsToCsv(designations, columns);
  const filename = buildTenantExportFilename(
    subdomain,
    options.filename?.trim() || "faculty-designations.csv",
  );
  return { csv, filename, count: designations.length };
}
