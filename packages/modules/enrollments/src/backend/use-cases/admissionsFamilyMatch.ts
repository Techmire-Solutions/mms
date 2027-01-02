import {
  collectContactRelationshipLinks,
  normalizeRelationshipTerm,
  personNameKey,
  phoneLookupDigits,
  type Contact,
} from "@mms/contracts";
import { findContactsMatchingUniqueValues, loadContactRuntimeDefaults } from "../deps.js";

export interface ApplicationFamilyInput {
  fullName: string;
  guardianName: string;
  phone: string | null | undefined;
  email: string | null | undefined;
}

export interface ApplicationFamilyMatch {
  /** Saved person the application's guardian already is, or null when they are new. */
  guardianContactId: string | null;
  /** Phone and email the applicant's own contact may hold (blank when someone else has them). */
  phone: string | undefined;
  email: string | undefined;
  /** Where the values that were left off went, for the applicant's contact notes. */
  notes: string[];
}

const RESPONSIBLE_ADULT_TERMS = new Set(["parent", "father", "mother", "guardian"]);

function contactName(contact: Contact): string {
  return (
    contact.name?.trim() || [contact.firstName, contact.lastName].filter(Boolean).join(" ").trim()
  );
}

async function findPhoneOwners(phone: string): Promise<Contact[]> {
  const { defaultPhoneCountryCode = "" } = await loadContactRuntimeDefaults();
  const wanted = new Set(phoneLookupDigits(phone, defaultPhoneCountryCode));
  if (wanted.size === 0) return [];
  const candidates: Contact[] = await findContactsMatchingUniqueValues({
    phoneDigits: [...wanted],
  });
  // The lookup also returns near matches (old number formats); keep the real owners only.
  return candidates.filter((contact) =>
    (contact.phones ?? []).some((entry) =>
      phoneLookupDigits(entry.number ?? "", entry.countryCode || defaultPhoneCountryCode).some(
        (digits) => wanted.has(digits),
      ),
    ),
  );
}

/** The guardian is the owner of the shared value, or the adult already linked to that owner. */
function findSavedGuardian(owners: Contact[], guardianName: string): string | null {
  const guardianKey = personNameKey(guardianName);
  if (!guardianKey) return null;
  const self = owners.find((owner) => personNameKey(contactName(owner)) === guardianKey);
  if (self) return String(self.id);
  for (const owner of owners) {
    const link = collectContactRelationshipLinks(owner).find(
      (entry) =>
        entry.contactId != null &&
        RESPONSIBLE_ADULT_TERMS.has(normalizeRelationshipTerm(entry.relationship)) &&
        personNameKey(entry.name) === guardianKey,
    );
    if (link) return String(link.contactId);
  }
  return null;
}

/**
 * Finds the family an application belongs to by its phone and email.
 *
 * A phone or email belongs to one contact per workspace, while a parent naturally applies with
 * their own number, and for a second child with the same one. Such a value stays with its owner.
 * An owner with the applicant's own name is most likely the applicant, so the value is kept and
 * Contacts refuses the duplicate person as before.
 */
export async function matchApplicationFamily(
  app: ApplicationFamilyInput,
): Promise<ApplicationFamilyMatch> {
  const phone = app.phone?.trim() ?? "";
  const email = app.email?.trim() ?? "";
  const phoneOwners = phone ? await findPhoneOwners(phone) : [];
  const emailOwners: Contact[] = email
    ? await findContactsMatchingUniqueValues({ emails: [email.toLowerCase()] })
    : [];
  const guardianContactId = findSavedGuardian([...phoneOwners, ...emailOwners], app.guardianName);
  const applicantKey = personNameKey(app.fullName);
  const otherOwner = (owners: Contact[]): Contact | undefined =>
    owners.some(
      (owner) =>
        personNameKey(contactName(owner)) === applicantKey &&
        String(owner.id) !== guardianContactId,
    )
      ? undefined
      : owners[0];
  const phoneOwner = otherOwner(phoneOwners);
  const emailOwner = otherOwner(emailOwners);
  const note = (label: string, value: string, owner: Contact): string =>
    `${label} on the application: ${value} (saved for ${contactName(owner) || "another contact"})`;
  return {
    guardianContactId,
    phone: phone && !phoneOwner ? phone : undefined,
    email: email && !emailOwner ? email : undefined,
    notes: [
      ...(phoneOwner ? [note("Phone", phone, phoneOwner)] : []),
      ...(emailOwner ? [note("Email", email, emailOwner)] : []),
    ],
  };
}
