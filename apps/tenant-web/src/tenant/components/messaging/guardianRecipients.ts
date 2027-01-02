import {
  getPrimaryPhone,
  studentFamilyContactIds,
  toMessagingRecipient,
  type Contact,
  type StandardMessagingRecipient,
  type Student,
} from "@mms/contracts";

/**
 * One recipient per family: the first of guardian, father, mother who has a phone number. A
 * student whose family has no saved number is messaged on their own. Siblings share one message.
 */
export function buildGuardianRecipients(
  students: readonly Student[],
  contacts: readonly Contact[],
): StandardMessagingRecipient[] {
  const contactById = new Map(contacts.map((contact) => [String(contact.id), contact]));
  const recipients = new Map<string, StandardMessagingRecipient>();
  for (const student of students) {
    const adult = studentFamilyContactIds(student)
      .map((id) => contactById.get(id))
      .find((contact) => contact && getPrimaryPhone(contact));
    const recipient = adult
      ? toMessagingRecipient(adult)
      : toMessagingRecipient({ ...student, id: student.contactId ?? student.id });
    recipients.set(String(recipient.id), recipient);
  }
  return [...recipients.values()];
}
