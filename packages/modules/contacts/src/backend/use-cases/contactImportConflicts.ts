import type { Contact } from "@mms/contracts";
import type { ContactsRepository } from "../repository/contactsRepository.js";
import type { ContactWriteContext } from "./contactWriteContextTypes.js";
import { prepareContactRecord } from "./contactValidationUseCases.js";
import { assertContactUniqueFields, ContactUniqueFieldError } from "./contactUniqueValidation.js";
import { typedPhoneForDigits } from "./contactPhoneDisplay.js";

const normalizedName = (contact: Partial<Contact>): string =>
  (contact.name?.trim() || [contact.firstName, contact.lastName].filter(Boolean).join(" "))
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

interface UniqueKeys {
  phones: string[];
  emails: string[];
}

/** Phone digits and lowercase emails as the database unique indexes compare them. */
function uniqueKeysOf(contact: Contact): UniqueKeys {
  const phones = (contact.phones ?? []).flatMap((phone) => {
    const number = phone.number?.trim() ?? "";
    if (!number) return [];
    const full = number.startsWith("+") ? number : `${phone.countryCode?.trim() ?? ""}${number}`;
    const digits = full.replace(/\D/g, "");
    return digits ? [digits] : [];
  });
  const emails = [contact.email, ...(contact.emails ?? []).map((email) => email.address)]
    .map((email) => email?.trim().toLowerCase() ?? "")
    .filter(Boolean);
  return { phones: [...new Set(phones)], emails: [...new Set(emails)] };
}

function displayName(contact: Partial<Contact>): string {
  return (
    contact.name?.trim() ||
    [contact.firstName, contact.lastName].filter(Boolean).join(" ").trim() ||
    "another contact"
  );
}

/** Reason when a phone or email is already used by a differently named saved or file contact. */
function sharedValueReason(
  keys: UniqueKeys,
  owner: Contact,
  where: string,
  typed: Contact,
): string | null {
  const ownerKeys = uniqueKeysOf(owner);
  const phone = keys.phones.find((digits) => ownerKeys.phones.includes(digits));
  if (phone) {
    const shown = typedPhoneForDigits(phone, typed, `+${phone}`);
    return `Phone number ${shown} already belongs to ${displayName(owner)}${where}`;
  }
  const email = keys.emails.find((address) => ownerKeys.emails.includes(address));
  if (email) return `Email address ${email} already belongs to ${displayName(owner)}${where}`;
  return null;
}

/**
 * Predicts, for each new import row (no saved match), whether its save would hit a unique-value
 * conflict: a phone, email or National ID that belongs to a differently named saved contact, or
 * to an earlier, differently named row of the same file. Returns one reason (or null) per row so
 * the preview reports these rows as errors instead of promising them as new.
 *
 * Read-only: no advisory locks; the import itself still enforces uniqueness on write.
 */
export async function findContactImportConflicts(
  tenant: string,
  rows: readonly Contact[],
  isSavedMatch: readonly boolean[],
  context: ContactWriteContext,
  repo: ContactsRepository,
): Promise<Array<string | null>> {
  const fileRows: Contact[] = [];
  const reasons: Array<string | null> = [];
  for (const [index, row] of rows.entries()) {
    if (isSavedMatch[index]) {
      reasons.push(null);
      continue;
    }
    const prepared = await prepareContactRecord(row, undefined, context, {
      allowLegacyPhones: true,
    });
    const name = normalizedName(prepared);
    const label = prepared.name?.trim();
    const withLabel = (reason: string) => (label ? `${label}: ${reason}` : reason);
    // A repeat of the same person later in the file is matched (skipped or updated) at import.
    const otherPeople = fileRows.filter((peer) => normalizedName(peer) !== name);
    const keys = uniqueKeysOf(prepared);
    // Phones and emails are unique per workspace in the database, whatever Setup says.
    const saved =
      keys.phones.length > 0 || keys.emails.length > 0
        ? await repo.findActiveContactsMatchingUniqueValues(
            tenant,
            { phoneDigits: keys.phones, emails: keys.emails, scalars: [] },
            [],
          )
        : [];
    const sharedReason =
      saved
        .filter((owner) => normalizedName(owner) !== name)
        .map((owner) => sharedValueReason(keys, owner, "", row))
        .find(Boolean) ??
      otherPeople
        .map((peer) => sharedValueReason(keys, peer, " (earlier in this file)", row))
        .find(Boolean);
    if (sharedReason) {
      reasons.push(withLabel(sharedReason));
      continue;
    }
    try {
      await assertContactUniqueFields(
        tenant,
        prepared,
        { context, acquireLocks: false, additionalPeers: otherPeople },
        [],
        repo,
      );
      reasons.push(null);
      // Only rows that would be saved can collide with later rows.
      fileRows.push(prepared);
    } catch (error: unknown) {
      if (!(error instanceof ContactUniqueFieldError)) throw error;
      reasons.push(withLabel(error.message));
    }
  }
  return reasons;
}
