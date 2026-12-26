import { and, eq } from "drizzle-orm";
import type { DbClient } from "@mms/db/client";
import {
  contactAddresses,
  contactEmails,
  contactPhones,
  contactSocials,
  contacts,
} from "@mms/db/schema";

/**
 * GDPR Article 17 in-place pseudonymization adapter. Extracted from
 * `services/gdprErasureService.ts` so the kernel service holds no Drizzle
 * (`mms-structure-naming.mdc` §1). Both functions accept the caller's client so a
 * restore/erasure transaction stays atomic.
 */

/** Overwrite every identifying scalar column on the contact row. */
export async function pseudonymizeContactRow(
  db: DbClient,
  tenant: string,
  contactId: string,
  now: Date,
): Promise<void> {
  if (typeof db.update !== "function") return;
  await db
    .update(contacts)
    .set({
      firstName: "Anonymized",
      lastName: "Subject",
      name: "Anonymized Subject",
      fatherName: null,
      gender: null,
      dob: null,
      whatsappStatus: "unknown",
      isSyed: false,
      lastCheckedAt: null,
      cnic: null,
      avatar: null,
      notes: null,
      aiSummary: null,
      deletedAt: now,
      deletionReason: "GDPR Article 17 Erasure Request",
      updatedAt: now,
    })
    .where(and(eq(contacts.workspaceSubdomain, tenant), eq(contacts.id, contactId)));
}

/** Clear normalized child rows and insert the pseudonymized email. */
export async function scrubContactChildPii(
  db: DbClient,
  tenant: string,
  contactId: string,
  pseudonymizedEmail: string,
): Promise<void> {
  if (typeof db.delete === "function") {
    await db
      .delete(contactPhones)
      .where(
        and(eq(contactPhones.workspaceSubdomain, tenant), eq(contactPhones.contactId, contactId)),
      );
    await db
      .delete(contactAddresses)
      .where(
        and(
          eq(contactAddresses.workspaceSubdomain, tenant),
          eq(contactAddresses.contactId, contactId),
        ),
      );
    await db
      .delete(contactSocials)
      .where(
        and(eq(contactSocials.workspaceSubdomain, tenant), eq(contactSocials.contactId, contactId)),
      );
    await db
      .delete(contactEmails)
      .where(
        and(eq(contactEmails.workspaceSubdomain, tenant), eq(contactEmails.contactId, contactId)),
      );
  }

  if (typeof db.insert === "function") {
    await db.insert(contactEmails).values({
      id: `email-gdpr-${contactId}`,
      workspaceSubdomain: tenant,
      contactId,
      address: pseudonymizedEmail,
      isPrimary: true,
      label: "GDPR Erasure",
    });
  }
}
