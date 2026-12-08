import { HttpDomainError } from "@mms/be-core/http/errors";
import {
  buildFacultyManagedRoleId,
  collectActiveTenureAssignableRoleIds,
  isFacultyProfileStatus,
  type FacultyEmployDesignationWriteRow,
} from "@mms/contracts";
import { findFacultyByContactId, listFacultyDesignations } from "../deps.js";

/** Enforces active faculty-designation constraints when assigning a role to a linked contact. */
export async function assertFacultyRoleAllowed(
  tenant: string,
  contactId: string | undefined,
  role: string | undefined,
): Promise<void> {
  if (!contactId || !role) return;
  const faculty = await findFacultyByContactId(tenant, contactId);
  if (!faculty) return;
  const definitions = await listFacultyDesignations(tenant, { limit: null });
  if (!definitions.some((d) => d.status === "active")) return;

  const tenures: FacultyEmployDesignationWriteRow[] =
    Array.isArray(faculty.employDesignations) && faculty.employDesignations.length > 0
      ? faculty.employDesignations
      : faculty.designationId
        ? [
            {
              designationId: String(faculty.designationId),
              designationStartDate: faculty.designationStartDate ?? null,
              designationEndDate: faculty.designationEndDate ?? null,
              employDesignationStatus: isFacultyProfileStatus(faculty.employDesignationStatus)
                ? faculty.employDesignationStatus
                : isFacultyProfileStatus(faculty.profileStatus)
                  ? faculty.profileStatus
                  : "active",
              employDesignationId: faculty.employDesignationId ?? null,
            },
          ]
        : [];

  const byId = new Map(definitions.map((d) => [d.id, d]));
  const hasActiveTenure = tenures.some((row) => {
    if (row.employDesignationStatus !== "active") return false;
    if (row.designationEndDate?.trim()) return false;
    const def = byId.get(row.designationId.trim());
    return Boolean(def && def.status === "active");
  });
  if (!hasActiveTenure) {
    throw new HttpDomainError(
      400,
      "faculty_designation_required",
      "Assign an active faculty designation before creating a user account",
    );
  }

  const allowedRoles = collectActiveTenureAssignableRoleIds(tenures, byId);
  if (allowedRoles.length === 0) return;
  if (allowedRoles.includes(role)) return;
  if (role === buildFacultyManagedRoleId(contactId) && allowedRoles.length > 1) return;
  throw new HttpDomainError(
    400,
    "faculty_role_not_allowed",
    `Role "${role}" is not assignable to the current designation`,
  );
}
