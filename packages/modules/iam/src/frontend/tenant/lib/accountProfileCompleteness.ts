import { contactHasEmail, contactHasPhone, type Contact } from "@mms/contracts";

/**
 * Profile completeness for the signed-in staff member.
 *
 * The contacts `calculateProfileCompleteness` helper needs the tenant FieldConfig
 * and form tabs; this page passed an empty config and therefore reported 0% for
 * every profile, even one with a name and email. The account page only owns the
 * core identity fields, so score those directly.
 */
export function computeAccountProfileCompleteness(contact: Contact | null | undefined): number {
  if (!contact) return 0;
  const checks = [
    Boolean(contact.name?.trim()),
    contactHasPhone(contact),
    contactHasEmail(contact),
    Boolean(contact.avatar),
    Boolean(contact.gender),
    Boolean(contact.dob),
    Boolean(contact.line1?.trim() || contact.address?.trim() || contact.city?.trim()),
  ];
  const filled = checks.filter(Boolean).length;
  return Math.round((filled / checks.length) * 100);
}
