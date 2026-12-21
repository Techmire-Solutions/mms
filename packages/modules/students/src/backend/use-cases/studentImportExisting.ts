import type { ImportExistingMatch } from "@mms/contracts";
import { findContactsMatchingUniqueValues, loadContactsSummaryByIdsForTenant } from "../deps.js";
import type { StudentsRepository } from "../repository/studentsRepository.js";
import { studentsRepository } from "../repository/studentsRepositoryAdapter.js";

/** The identity fields of an import row used to find the student it may already describe. */
export interface StudentImportIdentity {
  grNumber?: string;
  studentId?: string;
  phone?: string;
  email?: string;
  cnic?: string;
}

/** A saved student an import row matches, without the source row number. */
export type StudentExistingMatch = Omit<ImportExistingMatch, "row">;

const onlyDigits = (value: string): string => value.replace(/\D/g, "");
const lower = (value: string | undefined): string => (value ?? "").trim().toLowerCase();

/**
 * Looks up the person contact an import row's phone, email or National ID belongs to.
 * Mirrors `resolveImportContact`: the first matching contact is the one the import would reuse.
 */
export async function findImportRowContactId(row: StudentImportIdentity): Promise<string | null> {
  const phone = row.phone?.trim() ?? "";
  const email = row.email?.trim() ?? "";
  const cnic = row.cnic?.trim() ?? "";
  if (!phone && !email && !cnic) return null;
  const matches = (await findContactsMatchingUniqueValues({
    phoneDigits: phone ? [onlyDigits(phone)].filter(Boolean) : [],
    emails: email ? [email.toLowerCase()] : [],
    scalars: cnic ? [{ fieldKey: "cnic", normalized: cnic }] : [],
  })) as Array<{ id: string | number }>;
  const first = matches[0];
  return first ? String(first.id) : null;
}

/**
 * Finds, for each import row, the active student it duplicates: same GR Number, same Student ID,
 * or a phone/email/National ID belonging to a person who is already a student. Returns one entry
 * per row (null when the row is new). Runs inside the caller's tenant context.
 */
export async function findExistingStudentsForImport(
  tenant: string,
  rows: readonly StudentImportIdentity[],
  repo: StudentsRepository = studentsRepository,
): Promise<Array<StudentExistingMatch | null>> {
  if (rows.length === 0) return [];
  const [grOwners, studentIdOwners] = await Promise.all([
    repo.findActiveGrNumberOwners(
      tenant,
      rows.map((row) => row.grNumber ?? "").filter((gr) => gr.trim()),
    ),
    repo.findActiveStudentIdOwners(
      tenant,
      rows.map((row) => row.studentId ?? "").filter((sid) => sid.trim()),
    ),
  ]);

  const byRow: Array<{ studentId: string; matchedOn: string } | null> = rows.map((row) => {
    const grOwner = grOwners.get(lower(row.grNumber));
    if (grOwner) return { studentId: grOwner, matchedOn: "GR Number" };
    const sidOwner = studentIdOwners.get(lower(row.studentId));
    if (sidOwner) return { studentId: sidOwner, matchedOn: "Student ID" };
    return null;
  });

  // Rows not matched by a student number: is the person (by phone/email/ID) already a student?
  if (repo.findActiveContactOwners) {
    const contactIdByRow = new Map<number, string>();
    for (const [index, row] of rows.entries()) {
      if (byRow[index]) continue;
      const contactId = await findImportRowContactId(row);
      if (contactId) contactIdByRow.set(index, contactId);
    }
    if (contactIdByRow.size > 0) {
      const contactOwners = await repo.findActiveContactOwners(tenant, [
        ...contactIdByRow.values(),
      ]);
      for (const [index, contactId] of contactIdByRow) {
        const owner = contactOwners.get(contactId);
        if (owner) byRow[index] = { studentId: owner, matchedOn: "Phone, email or National ID" };
      }
    }
  }

  const studentIds = [...new Set(byRow.flatMap((match) => (match ? [match.studentId] : [])))];
  if (studentIds.length === 0) return byRow.map(() => null);
  const students = await repo.findByIds(tenant, studentIds);
  const contactIds = students.flatMap((student) =>
    student.contactId ? [String(student.contactId)] : [],
  );
  const contacts = (
    contactIds.length > 0 ? await loadContactsSummaryByIdsForTenant(tenant, contactIds) : []
  ) as Array<{ id: string | number; name?: string; firstName?: string; lastName?: string }>;
  const nameByContact = new Map(
    contacts.map((contact) => [
      String(contact.id),
      contact.name?.trim() || [contact.firstName, contact.lastName].filter(Boolean).join(" "),
    ]),
  );
  const labelById = new Map(
    students.map((student) => {
      const name = student.contactId ? nameByContact.get(String(student.contactId)) : undefined;
      const gr = student.grNumber?.trim();
      const label = [name || "Student", gr ? `(GR ${gr})` : ""].filter(Boolean).join(" ");
      return [String(student.id), label];
    }),
  );
  return byRow.map((match) =>
    match
      ? {
          existingId: match.studentId,
          existingLabel: labelById.get(match.studentId) ?? `Student ${match.studentId}`,
          matchedOn: match.matchedOn,
        }
      : null,
  );
}

/** The user-facing reason recorded for a row skipped because it duplicates a saved student. */
export function describeSkippedStudentDuplicate(match: StudentExistingMatch): string {
  return `Already exists: ${match.existingLabel} (same ${match.matchedOn}) — skipped`;
}
