import { and, eq } from "drizzle-orm";
import type { Contact } from "@mms/contracts";
import {
  contactRelationships,
  contactActivities,
  contactAttachments,
  contactBankDetails,
} from "@mms/db/schema";
import { type TenantTransaction } from "@mms/db/context";
import { assignUniqueChildIds } from "./contactChildIds.js";
import { requireDbDateValue } from "./dbDate.js";

type Transaction = TenantTransaction;

export async function syncContactEngagementChildrenTx(
  tx: Transaction,
  subdomain: string,
  contactId: string,
  contact: Contact,
): Promise<void> {
  // `undefined` = not provided by this write: keep the stored rows (R4-02/R4-04).
  if (contact.relationshipContacts !== undefined) {
    await tx
      .delete(contactRelationships)
      .where(
        and(
          eq(contactRelationships.workspaceSubdomain, subdomain),
          eq(contactRelationships.contactId, contactId),
        ),
      );
    if (contact.relationshipContacts.length > 0) {
      await tx.insert(contactRelationships).values(
        contact.relationshipContacts.map((r, idx) => ({
          id: `rel-${idx + 1}`,
          workspaceSubdomain: subdomain,
          contactId,
          relatedContactId: r.contactId ? String(r.contactId) : null,
          name: r.name ?? null,
          relationship: r.relationship ?? null,
          phone: r.phone ?? null,
          email: r.email ?? null,
          gender: r.gender ?? null,
          inferred: r.inferred ?? false,
          inferredFromContactId: r.inferredFromContactId ? String(r.inferredFromContactId) : null,
          inferenceDepth: r.inferenceDepth ?? 0,
          sortOrder: idx,
        })),
      );
    }
  }

  if (contact.activities !== undefined) {
    await tx
      .delete(contactActivities)
      .where(
        and(
          eq(contactActivities.workspaceSubdomain, subdomain),
          eq(contactActivities.contactId, contactId),
        ),
      );
    if (contact.activities.length > 0) {
      const ids = assignUniqueChildIds(contact.activities, (i) => `act-${i + 1}`);
      await tx.insert(contactActivities).values(
        contact.activities.map((act, idx) => ({
          id: ids[idx],
          workspaceSubdomain: subdomain,
          contactId,
          type: act.type,
          content: act.content,
          date: requireDbDateValue(act.date, "date"),
          by: act.by ?? null,
          sortOrder: idx,
        })),
      );
    }
  }

  if (contact.attachments !== undefined) {
    await tx
      .delete(contactAttachments)
      .where(
        and(
          eq(contactAttachments.workspaceSubdomain, subdomain),
          eq(contactAttachments.contactId, contactId),
        ),
      );
    if (contact.attachments.length > 0) {
      const ids = assignUniqueChildIds(contact.attachments, (i) => `att-${i + 1}`);
      await tx.insert(contactAttachments).values(
        contact.attachments.map((att, idx) => ({
          id: ids[idx],
          workspaceSubdomain: subdomain,
          contactId,
          // Client-provided metadata is bounded by the column widths; a long PDF
          // filename must not turn a normal save into a 500.
          name: String(att.name || "attachment").slice(0, 255),
          type: String(att.type || "application/octet-stream").slice(0, 100),
          size: Number.isFinite(att.size) ? Math.max(0, Math.trunc(att.size)) : 0,
          url: att.url,
          date: requireDbDateValue(att.date, "date"),
          sortOrder: idx,
        })),
      );
    }
  }

  if (contact.bankDetails !== undefined) {
    await tx
      .delete(contactBankDetails)
      .where(
        and(
          eq(contactBankDetails.workspaceSubdomain, subdomain),
          eq(contactBankDetails.contactId, contactId),
        ),
      );
    if (contact.bankDetails.length > 0) {
      const ids = assignUniqueChildIds(contact.bankDetails, (i) => `bnk-${i + 1}`);
      await tx.insert(contactBankDetails).values(
        contact.bankDetails.map((b, idx) => ({
          id: ids[idx],
          workspaceSubdomain: subdomain,
          contactId,
          bankName: b.bankName ?? null,
          accountTitle: b.accountTitle ?? null,
          accountNumber: b.accountNumber ?? null,
          sortOrder: b.sortOrder ?? idx,
        })),
      );
    }
  }
}

export async function bulkInsertContactEngagementChildrenTx(
  tx: Transaction,
  subdomain: string,
  rawContacts: Contact[],
): Promise<void> {
  const allRelationships = rawContacts.flatMap((c) => {
    const contactId = String(c.id);
    return (c.relationshipContacts ?? []).map((r, idx) => ({
      id: `rel-${contactId}-${idx + 1}`,
      workspaceSubdomain: subdomain,
      contactId,
      relatedContactId: r.contactId ? String(r.contactId) : null,
      name: r.name ?? null,
      relationship: r.relationship ?? null,
      phone: r.phone ?? null,
      email: r.email ?? null,
      gender: r.gender ?? null,
      inferred: r.inferred ?? false,
      inferredFromContactId: r.inferredFromContactId ? String(r.inferredFromContactId) : null,
      inferenceDepth: r.inferenceDepth ?? 0,
      sortOrder: idx,
    }));
  });
  if (allRelationships.length > 0) await tx.insert(contactRelationships).values(allRelationships);

  const allActivities = rawContacts.flatMap((c) => {
    const contactId = String(c.id);
    const rows = c.activities ?? [];
    const ids = assignUniqueChildIds(rows, (i) => `act-${contactId}-${i + 1}`);
    return rows.map((act, idx) => ({
      id: ids[idx],
      workspaceSubdomain: subdomain,
      contactId,
      type: act.type,
      content: act.content,
      date: requireDbDateValue(act.date, "date"),
      by: act.by ?? null,
      sortOrder: idx,
    }));
  });
  if (allActivities.length > 0) await tx.insert(contactActivities).values(allActivities);

  const allAttachments = rawContacts.flatMap((c) => {
    const contactId = String(c.id);
    const rows = c.attachments ?? [];
    const ids = assignUniqueChildIds(rows, (i) => `att-${contactId}-${i + 1}`);
    return rows.map((att, idx) => ({
      id: ids[idx],
      workspaceSubdomain: subdomain,
      contactId,
      name: String(att.name || "attachment").slice(0, 255),
      type: String(att.type || "application/octet-stream").slice(0, 100),
      size: Number.isFinite(att.size) ? Math.max(0, Math.trunc(att.size)) : 0,
      url: att.url,
      date: requireDbDateValue(att.date, "date"),
      sortOrder: idx,
    }));
  });
  if (allAttachments.length > 0) await tx.insert(contactAttachments).values(allAttachments);

  const allBankDetails = rawContacts.flatMap((c) => {
    const contactId = String(c.id);
    const rows = c.bankDetails ?? [];
    const ids = assignUniqueChildIds(rows, (i) => `bnk-${contactId}-${i + 1}`);
    return rows.map((b, idx) => ({
      id: ids[idx],
      workspaceSubdomain: subdomain,
      contactId,
      bankName: b.bankName ?? null,
      accountTitle: b.accountTitle ?? null,
      accountNumber: b.accountNumber ?? null,
      sortOrder: b.sortOrder ?? idx,
    }));
  });
  if (allBankDetails.length > 0) await tx.insert(contactBankDetails).values(allBankDetails);
}
