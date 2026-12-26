import type { Contact } from "@mms/contracts";
import { getRequestTenant } from "@mms/be-core/http";
import { loadContactsByIdsForTenant, upsertContact } from "../deps.js";
import { studentsRepository } from "../repository/studentsRepositoryAdapter.js";
import type { StudentImportIdentity } from "./studentImportExisting.js";
import { updateStudentById } from "./studentWriteUseCases.js";

/** The imported row fields the "update existing" policy may write. */
export interface StudentImportUpdateRow extends StudentImportIdentity {
  name?: string;
  gender?: string;
  dob?: string;
  city?: string;
  fatherName?: string;
  status?: string;
  registeredDate?: string;
  notes?: string;
  discountType?: string;
  discountPct?: number;
}

const text = (value: string | undefined): string | undefined => value?.trim() || undefined;
const digits = (value: string | undefined): string => (value ?? "").replace(/\D/g, "");

/** Student-owned columns present in the row; blank cells never clear a saved value. */
function buildStudentPatch(row: StudentImportUpdateRow): Record<string, unknown> {
  const patch: Record<string, unknown> = {
    grNumber: text(row.grNumber),
    studentId: text(row.studentId),
    status: text(row.status)?.toLowerCase(),
    registeredDate: text(row.registeredDate),
    notes: text(row.notes),
    discountType: text(row.discountType),
    discountPct: typeof row.discountPct === "number" ? row.discountPct : undefined,
  };
  return Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
}

/**
 * Person fields from the row merged onto the saved contact. Scalars are overwritten when the row
 * has a value; a new phone/email is added beside the saved ones instead of replacing them.
 */
function mergeContact(existing: Contact, row: StudentImportUpdateRow): Contact | null {
  const next: Contact = { ...existing };
  let changed = false;
  const assign = (
    key: "gender" | "dob" | "city" | "cnic" | "fatherName",
    value: string | undefined,
  ) => {
    if (value && value !== existing[key]) {
      next[key] = value;
      changed = true;
    }
  };
  const name = text(row.name);
  if (name && name !== existing.name) {
    const [firstName, ...rest] = name.split(/\s+/);
    next.name = name;
    next.firstName = firstName ?? name;
    next.lastName = rest.join(" ") || undefined;
    changed = true;
  }
  assign("gender", text(row.gender));
  assign("dob", text(row.dob));
  assign("city", text(row.city));
  assign("cnic", text(row.cnic));
  assign("fatherName", text(row.fatherName));
  const phone = text(row.phone);
  if (
    phone &&
    !(existing.phones ?? []).some((p) => digits(p.number).endsWith(digits(phone).slice(-10)))
  ) {
    next.phones = [
      ...(existing.phones ?? []),
      { label: "Mobile", number: phone, isPrimary: !existing.phones?.length },
    ];
    changed = true;
  }
  const email = text(row.email)?.toLowerCase();
  if (email && !(existing.emails ?? []).some((e) => e.address?.toLowerCase() === email)) {
    next.emails = [
      ...(existing.emails ?? []),
      { label: "Personal", address: email, isPrimary: !existing.emails?.length },
    ];
    changed = true;
  }
  return changed ? next : null;
}

/**
 * Writes an imported row onto the saved student it duplicates ("update existing" policy): the
 * student's own columns through the same `updateStudentById` path as an edit, and the person
 * fields onto the linked contact. Runs inside the caller's tenant transaction context.
 */
export async function applyStudentImportUpdate(
  studentId: string,
  row: StudentImportUpdateRow,
  actorId: string,
): Promise<void> {
  const tenant = getRequestTenant();
  if (!tenant) throw new Error("Tenant context required");
  const student = await studentsRepository.findById(tenant, studentId);
  if (!student || student.deletedAt) throw new Error("The matching student no longer exists");
  const patch = buildStudentPatch(row);
  if (Object.keys(patch).length > 0) {
    const saved = await updateStudentById(studentId, patch, { userId: actorId });
    if (!saved) throw new Error("The matching student could not be updated");
  }
  if (!student.contactId) return;
  const [contact] = (await loadContactsByIdsForTenant(tenant, [String(student.contactId)])) as
    Contact[] | [];
  if (!contact) return;
  const merged = mergeContact(contact, row);
  if (merged) await upsertContact(merged, { actorId });
}
