import {
  filterManualContactTags,
  getContactTags,
  mergeContacts as mergeContactRecords,
  sanitizeMergedContactForWrite,
  summarizeContactFieldChanges,
  type Contact,
} from "@mms/contracts";
import { invalidateDuplicateScanCache } from "./contactDuplicateScanUseCases.js";
import { getRequestTenant } from "@mms/be-core/http";
import {
  reconcileContactSystemTags,
  removeSystemTagsForContacts,
} from "../systemTags/contactSystemTagUseCases.js";
import { runInTransaction } from "@mms/db/client";
import {
  assertContactUniqueFields,
  mergeContactPatch,
  prepareContactRecord,
  validateContactDynamic,
} from "./contactValidationUseCases.js";
import { stripUnreadableContactWriteKeys } from "./contactViewerWriteGuard.js";
import { assertContactAttachmentUrls } from "./contactAttachmentUrls.js";
import { loadContactWriteContext } from "./contactWriteContext.js";
import {
  inferAndReconcileContactSystemTags,
  loadPreviousRelationshipTargets,
} from "./contactRelationshipIds.js";
import { broadcastCollection } from "@mms/be-core/realtime";
import { invalidateMultiTierCache } from "@mms/be-core/cache";
import { ConflictError, NotFoundError, ValidationError } from "@mms/be-core/http/errors";
import { archiveMergeLoser } from "./contactMergeArchive.js";
import {
  auditContactBulkSaved,
  auditContactBulkTagged,
  auditContactMerged,
} from "./contactWriteAudit.js";
import type { ContactsRepository } from "../repository/contactsRepository.js";
import { contactsRepository } from "../repository/contactsRepositoryAdapter.js";

const CONTACT_VERSION_CONFLICT =
  "This contact was changed by someone else. Reload it and try again.";

export interface MergeContactsOptions {
  /** Acting role — its unreadable tabs are never written by the merge (R4-03). */
  viewerRole?: string;
  /** `updatedAt` of the surviving contact the caller decided to merge on (R4-05). */
  expectedKeepUpdatedAt?: string;
}

export async function mergeContactsById(
  keepId: string,
  deleteId: string,
  mergedInput: Contact | undefined,
  deletedBy: string,
  repo: ContactsRepository = contactsRepository,
  options: MergeContactsOptions = {},
): Promise<Contact> {
  const context = await loadContactWriteContext();
  const expectedKeepUpdatedAt = options.expectedKeepUpdatedAt?.trim();
  if (expectedKeepUpdatedAt && Number.isNaN(Date.parse(expectedKeepUpdatedAt))) {
    throw new ValidationError("Invalid x-expected-updated-at header");
  }
  const saved = await runInTransaction(async () => {
    const tenant = getRequestTenant();
    if (!tenant) throw new Error("Tenant context required");
    if (String(keepId) === String(deleteId)) {
      throw new ValidationError("Cannot merge a contact into itself");
    }
    const keep = await repo.findById(tenant, keepId);
    const other = await repo.findById(tenant, deleteId);
    if (!keep || keep.deletedAt) throw new NotFoundError("Keep contact not found");
    if (!other || other.deletedAt) throw new NotFoundError("Delete contact not found");
    // Merge is a whole-row write: reject a stale snapshot instead of silently reverting a committed edit.
    if (expectedKeepUpdatedAt && keep.updatedAt && keep.updatedAt !== expectedKeepUpdatedAt) {
      throw new ConflictError(CONTACT_VERSION_CONFLICT);
    }

    // `merged` is a patch onto `keep`, carrying over only summary-unhydrated child unions from `other`.
    const viewerSafeInput = mergedInput
      ? stripUnreadableContactWriteKeys(mergedInput, options.viewerRole, context.fieldConfig)
      : undefined;
    const baseUnion = mergeContactRecords(keep, other);
    const patchTarget: Contact = {
      ...keep,
      ...(baseUnion.education ? { education: baseUnion.education } : {}),
      ...(baseUnion.experience ? { experience: baseUnion.experience } : {}),
      ...(baseUnion.skills ? { skills: baseUnion.skills } : {}),
      ...(baseUnion.bankDetails ? { bankDetails: baseUnion.bankDetails } : {}),
      ...(baseUnion.activities ? { activities: baseUnion.activities } : {}),
      ...(baseUnion.attachments ? { attachments: baseUnion.attachments } : {}),
    };
    const rawMergedSource = viewerSafeInput
      ? (() => {
          const patched = mergeContactPatch(patchTarget, { ...viewerSafeInput, id: keepId });
          // Summary-list merges send `[]` for unhydrated heavy collections; preserve `baseUnion`.
          // A merge never drops data: a list the client sent empty (or omitted) falls back to
          // the server's fresh union of both records.
          const keepUnion = <K extends "phones" | "emails" | "addresses" | "socials">(key: K) =>
            patched[key]?.length || !baseUnion[key]?.length ? patched[key] : baseUnion[key];
          return {
            ...patched,
            phones: keepUnion("phones"),
            emails: keepUnion("emails"),
            addresses: keepUnion("addresses"),
            socials: keepUnion("socials"),
            education:
              patched.education?.length || !baseUnion.education?.length
                ? patched.education
                : baseUnion.education,
            experience:
              patched.experience?.length || !baseUnion.experience?.length
                ? patched.experience
                : baseUnion.experience,
            skills:
              patched.skills?.length || !baseUnion.skills?.length
                ? patched.skills
                : baseUnion.skills,
            bankDetails:
              patched.bankDetails?.length || !baseUnion.bankDetails?.length
                ? patched.bankDetails
                : baseUnion.bankDetails,
            activities:
              patched.activities?.length || !baseUnion.activities?.length
                ? patched.activities
                : baseUnion.activities,
            attachments:
              patched.attachments?.length || !baseUnion.attachments?.length
                ? patched.attachments
                : baseUnion.attachments,
          };
        })()
      : baseUnion;
    const mergedSource = {
      ...sanitizeMergedContactForWrite(rawMergedSource as Record<string, unknown>),
      id: keepId,
    } as Contact;
    // The survivor is a full-row write: enforce Setup's required fields/tabs and
    // the optional blueprint version lock before it replaces the stored record.
    await validateContactDynamic(tenant, mergedSource, {
      viewerRole: options.viewerRole,
      fieldConfig: context.fieldConfig,
      savedContacts: [keep, other],
    });
    const prepared = await prepareContactRecord(mergedSource, keepId, context, {
      allowLegacyPhones: true,
    });
    assertContactAttachmentUrls(prepared, tenant, [
      ...(keep.attachments ?? []).map((attachment) => attachment.url),
      ...(other.attachments ?? []).map((attachment) => attachment.url),
    ]);
    await assertContactUniqueFields(
      tenant,
      prepared,
      { language: "en", excludeContactIds: [deleteId], context },
      [],
      repo,
    );
    const next: Contact = {
      ...sanitizeMergedContactForWrite(keep as Record<string, unknown>),
      ...prepared,
      id: keepId,
      createdBy: keep.createdBy,
      updatedBy: deletedBy,
      deletedAt: undefined,
      deletedBy: undefined,
      deletionReason: undefined,
      updatedAt: new Date().toISOString(),
    };

    await archiveMergeLoser(repo, tenant, other, keepId, deleteId, deletedBy);
    if (expectedKeepUpdatedAt) {
      const savedUpdatedAt = await repo.saveIfVersionMatches(tenant, next, expectedKeepUpdatedAt);
      if (!savedUpdatedAt) throw new ConflictError(CONTACT_VERSION_CONFLICT);
      next.updatedAt = savedUpdatedAt;
    } else {
      next.updatedAt = await repo.save(tenant, next);
    }
    await inferAndReconcileContactSystemTags({
      tenant,
      contact: next,
      previousContact: keep,
      repo,
      actorId: deletedBy,
      relationshipPairs: context.relationshipPairs,
      beforeReconcile: async () => {
        await repo.reparentContactReferences(tenant, keepId, deleteId, deletedBy);
        await removeSystemTagsForContacts(tenant, [deleteId]);
      },
      reconcileContactIds: [keepId],
    });
    await auditContactMerged({
      tenant,
      keepId: String(keepId),
      deleteId: String(deleteId),
      actorId: deletedBy,
    });
    await invalidateDuplicateScanCache();
    return next;
  });
  const tenant = getRequestTenant();
  if (tenant) await invalidateMultiTierCache({ tenantId: tenant, domain: "contacts" });
  await broadcastCollection("contacts");
  return saved;
}

/** Bulk persist pre-validated contacts (Google sync batch import) through the storage gateway. */
export async function bulkSaveContacts(
  contacts: Contact[],
  options: { actorId?: string; action?: "create" | "update" } = {},
  repo: ContactsRepository = contactsRepository,
): Promise<void> {
  const tenant = getRequestTenant();
  if (!tenant || contacts.length === 0) return;
  await runInTransaction(async () => {
    const ids = contacts
      .map((contact) => contact.id)
      .filter((id): id is string | number => id != null)
      .map(String);
    // Bulk saves are blind upserts, so no legacy attachment URL is grandfathered:
    // every attachment must be a tenant-scoped upload path (fail closed).
    for (const contact of contacts) {
      assertContactAttachmentUrls(contact, tenant);
    }
    // Removed relationship links must be reconciled too: read prior targets before the write.
    const previousTargets = await loadPreviousRelationshipTargets(repo, tenant, ids);
    // Capture pre-merge state once for a minimized audit field-diff (mms-data-layer §5.1).
    const existingById = new Map<string, Contact>();
    if (options.action === "update" && ids.length > 0) {
      for (const existing of await repo.findByIds(tenant, ids)) {
        existingById.set(String(existing.id), existing);
      }
    }
    // Bulk save is a blind upsert: stamp the actor or created_by/updated_by stay null.
    if (options.actorId) {
      for (const contact of contacts) {
        contact.updatedBy = options.actorId;
        if (options.action === "create") contact.createdBy = options.actorId;
      }
    }
    await repo.bulkSave(tenant, contacts);
    if (ids.length > 0) {
      await reconcileContactSystemTags(tenant, [...ids, ...previousTargets]);
    }
    // Per-record audit rows commit with the write; the caller distinguishes create vs update.
    const action = options.action ?? "update";
    for (const contact of contacts) {
      const previous = existingById.get(String(contact.id));
      await auditContactBulkSaved({
        tenant,
        contactId: String(contact.id),
        actorId: options.actorId,
        action,
        fieldDiff: previous ? summarizeContactFieldChanges(previous, contact) : undefined,
      });
    }
  });
  await invalidateMultiTierCache({ tenantId: tenant, domain: "contacts" });
}

export async function bulkTagContacts(
  ids: string[],
  options: { addTags?: string[]; removeTags?: string[]; actorId?: string },
  repo: ContactsRepository = contactsRepository,
): Promise<{ updatedCount: number }> {
  const result = await runInTransaction(async () => {
    const tenant = getRequestTenant();
    if (!tenant) throw new Error("Tenant context required");
    const contactsToUpdate = await repo.findByIds(tenant, ids);
    const toAdd = filterManualContactTags(options.addTags ?? []);
    const toRemove = new Set(
      filterManualContactTags(options.removeTags ?? []).map((t) => t.toLowerCase()),
    );

    const toSave: Contact[] = [];
    for (const c of contactsToUpdate) {
      if (c.deletedAt) continue;
      // Module-managed tags are read-only: compute only over manual tags.
      const currentTags = filterManualContactTags(getContactTags(c));
      const tagSet = new Set(currentTags);
      let changed = false;

      // Case-insensitive on both ends: adding `Maths` to a contact tagged
      // `maths` must not create a duplicate tag, matching the remove behaviour.
      const existingLower = new Set([...tagSet].map((tag) => tag.toLowerCase()));
      for (const tag of toAdd) {
        const key = tag.toLowerCase();
        if (existingLower.has(key)) continue;
        tagSet.add(tag);
        existingLower.add(key);
        changed = true;
      }
      for (const tag of tagSet) {
        if (toRemove.has(tag.toLowerCase())) {
          tagSet.delete(tag);
          changed = true;
        }
      }

      if (!changed) continue;

      const nextTags = [...tagSet];
      const next: Contact = {
        ...c,
        tags: nextTags,
        updatedAt: new Date().toISOString(),
      };
      toSave.push(next);
    }
    if (toSave.length > 0) {
      // Tag-only write: never re-save hydrated children from this snapshot, or a
      // concurrent phone/email edit would be reverted (C-03).
      await repo.replaceContactTags(
        tenant,
        toSave.map((contact) => ({ id: String(contact.id), tags: contact.tags ?? [] })),
        options.actorId,
      );
      // Audit each changed record inside the write transaction (bulk delete/restore
      // do the same); the route-level summary row is not the authoritative record.
      const previousById = new Map(contactsToUpdate.map((c) => [String(c.id), c]));
      for (const contact of toSave) {
        const previousTags = filterManualContactTags(
          getContactTags(previousById.get(String(contact.id)) ?? contact),
        );
        const previousLower = new Set(previousTags.map((tag) => tag.toLowerCase()));
        const nextTags = filterManualContactTags(contact.tags ?? []);
        const nextLower = new Set(nextTags.map((tag) => tag.toLowerCase()));
        await auditContactBulkTagged({
          tenant,
          contactId: String(contact.id),
          actorId: options.actorId,
          addedTags: nextTags.filter((tag) => !previousLower.has(tag.toLowerCase())),
          removedTags: previousTags.filter((tag) => !nextLower.has(tag.toLowerCase())),
        });
      }
      await invalidateDuplicateScanCache();
    }
    return { updatedCount: toSave.length };
  });
  if (result.updatedCount > 0) {
    const tenant = getRequestTenant();
    if (tenant) {
      await invalidateMultiTierCache({ tenantId: tenant, domain: "contacts" });
    }
    await broadcastCollection("contacts");
  }
  return result;
}
