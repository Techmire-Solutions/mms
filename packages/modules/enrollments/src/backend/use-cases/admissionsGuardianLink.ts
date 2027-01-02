import { randomUUID } from "node:crypto";
import type { Contact, RelationshipContact, User } from "@mms/contracts";
import { upsertContact } from "../deps.js";

/** Relationship label written on the student's contact for an application guardian. */
export const GUARDIAN_RELATIONSHIP = "guardian";

/**
 * Creates the guardian's own contact from an application.
 *
 * The phone and email on the application are the parent's or guardian's, so they are saved here
 * and not on the student. The caller passes only values no other contact has. Returns null for a
 * blank name so the caller can fall back to `students.guardian_name`.
 */
export async function createGuardianContact(
  guardianName: string,
  user: User | undefined,
  details: { phone?: string; email?: string } = {},
): Promise<string | null> {
  const name = guardianName.trim();
  if (!name) return null;
  const [firstName, ...rest] = name.split(/\s+/);
  const contact: Contact = {
    id: randomUUID(),
    name,
    firstName: firstName ?? name,
    lastName: rest.join(" ") || undefined,
    phone: details.phone,
    email: details.email,
  };
  // Little is known here, so the workspace's required contact fields cannot be met yet.
  const saved = await upsertContact(contact, {
    ...(user ? { user } : {}),
    allowMissingRequired: true,
  });
  return String(saved.contact.id);
}

/** The guardian link to store on the student's contact, or none when there is no guardian contact. */
export function guardianRelationships(
  guardianContactId: string | null,
  guardianName: string,
): RelationshipContact[] | undefined {
  if (!guardianContactId) return undefined;
  return [
    {
      contactId: guardianContactId,
      name: guardianName.trim(),
      relationship: GUARDIAN_RELATIONSHIP,
    },
  ];
}
