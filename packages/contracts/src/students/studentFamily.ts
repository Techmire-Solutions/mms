/** Linked family members of a student, as hydrated from the student's contact. */
export interface StudentFamilyLinks {
  guardianContactId?: string | number | null;
  fatherContactId?: string | number | null;
  motherContactId?: string | number | null;
  fatherName?: string | null;
}

/** Linked guardian, father and mother contact ids, in the order the family is contacted. */
export function studentFamilyContactIds(student?: StudentFamilyLinks | null): string[] {
  const ids = [student?.guardianContactId, student?.fatherContactId, student?.motherContactId]
    .map((id) => (id == null ? "" : String(id).trim()))
    .filter(Boolean);
  return [...new Set(ids)];
}

/**
 * True when two students belong to one family: any linked parent or guardian in common, or the
 * same non-blank father name. A missing parent never counts as a match, so two students who only
 * have a mother linked are not siblings just because neither has a father.
 */
export function studentsShareFamily(left: StudentFamilyLinks, right: StudentFamilyLinks): boolean {
  const ids = new Set(studentFamilyContactIds(left));
  if (studentFamilyContactIds(right).some((id) => ids.has(id))) return true;
  const fatherName = (left.fatherName ?? "").trim().toLowerCase();
  return fatherName !== "" && fatherName === (right.fatherName ?? "").trim().toLowerCase();
}
