import {
  resolveStudentContactProfileGaps,
  resolveStudentContactProfileRequirements,
  resolveStudentGuardianLinks,
  type Contact,
  type FieldDefinition,
  type Student,
  type ValidationError,
} from "@mms/contracts";

/** Student-form fields stored on the linked contact → the contact form tab that edits them. */
const CONTACT_TAB_BY_STUDENT_FIELD: Readonly<Record<string, string>> = {
  contactRelationships: "relationship",
  address: "addresses",
  education: "education",
  phone: "phones",
  email: "emails",
  gender: "basic",
  dob: "basic",
};

/** Contact form tab owning the first error fixable on the linked contact, or `null`. */
export function findStudentContactErrorTab(errors: readonly ValidationError[]): string | null {
  for (const { fieldId } of errors) {
    const tab = CONTACT_TAB_BY_STUDENT_FIELD[fieldId];
    if (tab) return tab;
  }
  return null;
}

/** Drops the contact-level errors that the just-saved contact no longer has. */
export function reconcileStudentContactErrors(
  errors: readonly ValidationError[],
  studentDraft: Partial<Student>,
  contact: Contact,
  fields: Record<string, FieldDefinition[]>,
): ValidationError[] {
  const gaps = resolveStudentContactProfileGaps(
    contact,
    resolveStudentContactProfileRequirements(fields),
    resolveStudentGuardianLinks(studentDraft, contact),
  );
  const stillMissing: Record<string, boolean> = {
    contactRelationships: gaps.relationships,
    address: gaps.address,
    education: gaps.education,
    phone: gaps.phone,
    email: gaps.email,
    gender: !contact.gender?.trim(),
    dob: !contact.dob?.trim(),
  };
  return errors.filter(({ fieldId }) => stillMissing[fieldId] ?? true);
}
