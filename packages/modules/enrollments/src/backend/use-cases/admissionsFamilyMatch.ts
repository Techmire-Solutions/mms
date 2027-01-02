import {
  collectContactRelationshipLinks,
  normalizeRelationshipTerm,
  personNameKey,
  phoneLookupDigits,
  type Contact,
} from "@mms/contracts";
import { ConflictError } from "@mms/be-core/http/errors";
import {
  findContactsMatchingUniqueValues,
  loadContactRuntimeDefaults,
  loadContactsByIds,
} from "../deps.js";

export interface ApplicationFamilyInput {
  fullName: string;
  guardianName: string;
  phone: string | null | undefined;
  email: string | null | undefined;
}

export interface ApplicationFamilyMatch {
  /** Saved person the application's guardian already is, or null when they are new. */
  guardianContactId: string | null;
  /** Phone and email nobody has yet, for the guardian's new contact. Blank when already saved. */
  phone: string | undefined;
  email: string | undefined;
  /** Values not saved on a person by this approval, for the applicant's contact notes. */
  notes: string[];
}

const RESPONSIBLE_ADULT_TERMS = new Set(["parent", "father", "mother", "guardian"]);

const DEPENDENT_TERMS = new Set(["child", "son", "daughter", "dependent"]);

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

/** Refuses an applicant who is already saved: as the owner of the value, or as the guardian's child. */
async function assertApplicantIsNew(
  app: ApplicationFamilyInput,
  owners: Contact[],
  guardianContactId: string | null,
): Promise<void> {
  const applicantKey = personNameKey(app.fullName);
  let relatives = owners.filter((owner) => String(owner.id) !== guardianContactId);
  if (guardianContactId) {
    const [guardian]: Contact[] = await loadContactsByIds([guardianContactId]);
    const childIds = collectContactRelationshipLinks(guardian)
      .filter((link) => DEPENDENT_TERMS.has(normalizeRelationshipTerm(link.relationship)))
      .flatMap((link) => (link.contactId ? [String(link.contactId)] : []));
    const children: Contact[] = childIds.length > 0 ? await loadContactsByIds(childIds) : [];
    relatives = [...relatives, ...children];
  }
  if (relatives.some((person) => personNameKey(contactName(person)) === applicantKey)) {
    throw new ConflictError(
      `${app.fullName.trim()} is already saved in Contacts with this family's phone or email. ` +
        "Approve with the existing student, or reject this application as a duplicate",
    );
  }
}

/**
 * Finds the family an application belongs to by its phone and email.
 *
 * The phone and email on the form are the parent's or guardian's. Each belongs to one contact per
 * workspace, so a value that is already saved stays with its owner, and a guardian who is already
 * saved is linked as they are: a public form never changes a saved person's details.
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
  const owners = [...phoneOwners, ...emailOwners];
  const guardianContactId = findSavedGuardian(owners, app.guardianName);
  await assertApplicantIsNew(app, owners, guardianContactId);
  const notes: string[] = [];
  const place = (label: string, value: string, owner: Contact | undefined): string | undefined => {
    if (!value) return undefined;
    if (!owner && !guardianContactId) return value;
    if (owner && String(owner.id) === guardianContactId) return undefined;
    const where = owner
      ? `saved for ${contactName(owner) || "another contact"}`
      : `not yet saved for ${app.guardianName.trim()}`;
    notes.push(`${label} on the application: ${value} (${where})`);
    return undefined;
  };
  return {
    guardianContactId,
    phone: place("Phone", phone, phoneOwners[0]),
    email: place("Email", email, emailOwners[0]),
    notes,
  };
}
