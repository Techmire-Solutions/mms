import {
  createContactLookupMap,
  hydrateStudentFromContacts,
  resolveStudentGuardianLinks,
  type Contact,
  type Student,
} from "@mms/contracts";
import { loadContactsByIdsForTenant, loadContactsSummaryByIdsForTenant } from "../deps.js";

type ContactWithRelationships = Contact & {
  relationshipContacts?: Array<{
    contactId?: string | number;
    relationship?: string;
    name?: string;
    gender?: string;
  }>;
  relationships?: Array<{
    contactId?: string | number;
    relationship?: string;
    name?: string;
    gender?: string;
  }>;
};

/** Copies each linked person's own gender onto the link, which decides father vs mother. */
function withLinkedGenders(
  contact: ContactWithRelationships,
  contactById: Map<string, ContactWithRelationships>,
): ContactWithRelationships {
  const withGender = <T extends { contactId?: string | number }>(link: T): T => {
    const gender = link.contactId
      ? contactById.get(String(link.contactId))?.gender?.trim()
      : undefined;
    return gender ? { ...link, gender } : link;
  };
  return {
    ...contact,
    relationshipContacts: contact.relationshipContacts?.map((link) => withGender(link)),
    relationships: contact.relationships?.map((link) => withGender(link)),
  };
}

function fetchContacts(tenant: string, ids: string[]): Promise<Contact[]> {
  const fn =
    typeof loadContactsSummaryByIdsForTenant === "function"
      ? loadContactsSummaryByIdsForTenant
      : loadContactsByIdsForTenant;
  return fn(tenant, ids);
}

/**
 * Two-pass hydrate: load primary (+ legacy parent) contacts, derive guardians from
 * Contact relationships, then load any newly discovered guardian contact ids. Links saved by
 * the contact form carry no gender, so father and mother are settled only after the second load.
 *
 * Uses lean summary hydration (phones, emails, addresses, relationships) to avoid
 * over-fetching heavy child subcollections (educations, skills, bank details).
 * The tenant is passed explicitly so hydration works outside a tenant-scoped request.
 */
export async function hydrateStudentsFromContacts(
  tenant: string,
  rows: Student[],
): Promise<Student[]> {
  if (rows.length === 0) return [];

  const firstPassIds = new Set<string>();
  for (const row of rows) {
    for (const id of [
      row.contactId,
      row.fatherContactId,
      row.motherContactId,
      row.guardianContactId,
    ]) {
      if (id != null && id !== "") firstPassIds.add(String(id));
    }
  }

  let contacts = (
    firstPassIds.size === 0 ? [] : await fetchContacts(tenant, [...firstPassIds])
  ) as ContactWithRelationships[];
  const contactById = new Map(contacts.map((contact) => [String(contact.id), contact]));

  const withDerived = rows.map((row) => {
    const primary =
      row.contactId != null && row.contactId !== ""
        ? contactById.get(String(row.contactId))
        : undefined;
    const guardians = resolveStudentGuardianLinks(row, primary ?? null);
    return {
      ...row,
      fatherContactId: guardians.fatherContactId,
      motherContactId: guardians.motherContactId,
      guardianContactId: guardians.guardianContactId,
      fatherName: guardians.fatherName,
      motherName: guardians.motherName,
      guardianName: guardians.guardianName,
    } as Student;
  });

  const secondPassIds = new Set<string>();
  for (const row of withDerived) {
    for (const id of [row.fatherContactId, row.motherContactId, row.guardianContactId]) {
      if (id != null && id !== "" && !contactById.has(String(id))) {
        secondPassIds.add(String(id));
      }
    }
  }
  if (secondPassIds.size > 0) {
    const more = (await fetchContacts(tenant, [...secondPassIds])) as ContactWithRelationships[];
    contacts = [...contacts, ...more];
  }

  const loadedById = new Map(contacts.map((contact) => [String(contact.id), contact]));
  const contactMap = createContactLookupMap(
    contacts.map((contact) => withLinkedGenders(contact, loadedById)) as never,
  );
  // From the stored rows, not `withDerived`: its first guess must not survive as a fallback.
  return rows.map((row) => hydrateStudentFromContacts(row, contactMap as never));
}
