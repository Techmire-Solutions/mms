import type {
  Contact,
  ContactsCommandMetricsSnapshot,
  ContactsListPageResult,
  ContactsListQuery,
  ContactsMonthlyYearCounts,
  ContactsReportAnalyticsSnapshot,
  ContactsWidgetAggregateResult,
  ContactsWidgetQuery,
  FieldConfig,
} from "@mms/contracts";
import type {
  ContactDuplicateCandidateKeys,
  ContactUniqueLookupValues,
} from "./contactRepository.js";

import type { SoftDeleteListFilter } from "@mms/be-core/data";

/** Duplicate-scan key shape — re-exported from the module interface so use cases never import the db layer. */
export type { ContactDuplicateCandidateKeys, ContactUniqueLookupValues };

/** Soft-delete visibility filter shared by list/count repository reads. */
export type ContactDeletedFilter = SoftDeleteListFilter;

export interface ListContactsOptions {
  deleted?: ContactDeletedFilter;
}

export interface ContactsCommandMetricsOptions {
  periodDays?: number;
  duplicatePairCount?: number;
}

export interface ContactsReportAnalyticsOptions {
  periodDays?: number;
  referenceDate?: Date;
}

/**
 * Sole gateway to contact storage.
 *
 * Use cases depend on this interface — never on concrete Drizzle functions —
 * so persistence can be swapped (tests, future data source) without touching
 * domain orchestration. The Drizzle implementation lives in
 * `contactsRepositoryAdapter.ts`.
 */
export interface ContactsRepository {
  countByWorkspace(tenant: string, options?: ListContactsOptions): Promise<number>;
  /**
   * Latest contact write timestamp for the tenant — the duplicate-scan cache
   * generation token (C-02). Optional so test fakes/alternate adapters can opt out.
   */
  getLatestWriteAt?(tenant: string): Promise<string | null>;
  listPage(
    tenant: string,
    query: ContactsListQuery & {
      afterId?: string;
      skipCount?: boolean;
      /** Hydrate only phones/emails (messaging recipients) instead of the directory summary. */
      recipientProjection?: boolean;
    },
  ): Promise<ContactsListPageResult & { nextCursor?: string }>;
  findById(
    tenant: string,
    id: string,
    options?: { includeDeleted?: boolean },
  ): Promise<Contact | null>;
  findByIds(
    tenant: string,
    ids: string[],
    options?: { includeDeleted?: boolean },
  ): Promise<Contact[]>;
  findSummaryByIds?(tenant: string, ids: string[]): Promise<Contact[]>;
  /**
   * Persists the contact and returns the row's stored `updated_at` (ISO).
   *
   * The version token must come from the database write, not from the pre-write
   * record: responses echo it and clients present it as `x-expected-updated-at`
   * on the next save.
   */
  save(tenant: string, contact: Contact): Promise<string>;
  /**
   * Save only when the stored `updated_at` still matches the client's token
   * (millisecond-truncated comparison). Returns the new stored `updated_at` on
   * success, or `null` on a stale version / concurrently removed row; callers map
   * that to 409 (`mms-api-interface` §6).
   */
  saveIfVersionMatches(
    tenant: string,
    contact: Contact,
    expectedUpdatedAt: string,
  ): Promise<string | null>;
  /**
   * Replace contact tags only (delete + insert `contact_tags`, bump the parent
   * `updated_at`). Never rewrites child collections, so a tag change cannot
   * revert a concurrent phone/email edit.
   */
  replaceContactTags(
    tenant: string,
    updates: Array<{ id: string; tags: string[] }>,
    updatedBy?: string,
  ): Promise<number>;
  bulkSave(tenant: string, contacts: Contact[]): Promise<void>;
  bulkSoftDelete?(
    tenant: string,
    ids: string[],
    deletedBy?: string,
    deletionReason?: string,
  ): Promise<{ succeeded: number; failed: number }>;
  findExistingNormalizedContactNames(tenant: string, names: string[]): Promise<Set<string>>;
  findActiveContactsMatchingUniqueValues(
    tenant: string,
    values: ContactUniqueLookupValues,
    excludeIds?: Array<string | number>,
  ): Promise<Contact[]>;
  findContactDuplicateCandidateIds(
    tenant: string,
    keys: ContactDuplicateCandidateKeys,
    excludeIds?: Array<string | number>,
  ): Promise<string[]>;
  findContactDuplicateBlockedIds(tenant: string, namePrefixes: string[]): Promise<string[]>;
  /**
   * Which of `ids` are a parent/guardian of some active child (relationship links or
   * student father/mother/guardian ids). Optional so test fakes can opt out.
   */
  findContactGuardianIds?(tenant: string, ids: string[]): Promise<string[]>;
  reparentContactReferences(
    tenant: string,
    keepId: string,
    deleteId: string,
    actorId?: string,
  ): Promise<void>;
  /** Take transaction-scoped advisory locks on normalized unique values (TOCTOU guard). */
  acquireUniqueValueLocks(tenant: string, lockKeys: string[]): Promise<void>;

  aggregateCommandMetrics(
    tenant: string,
    fieldConfig: FieldConfig,
    options?: ContactsCommandMetricsOptions,
  ): Promise<ContactsCommandMetricsSnapshot>;
  aggregateReportAnalytics(
    tenant: string,
    options?: ContactsReportAnalyticsOptions,
  ): Promise<ContactsReportAnalyticsSnapshot>;
  aggregateMonthlyCreatedCounts(
    tenant: string,
    years: number[],
    monthCount?: number,
    language?: string,
  ): Promise<ContactsMonthlyYearCounts[]>;
  aggregateWidgetQueries(
    tenant: string,
    queries: ContactsWidgetQuery[],
  ): Promise<Record<string, ContactsWidgetAggregateResult>>;
  guardDeleteDependents?(tenant: string, ids: string[]): Promise<void>;
  /** Per-contact active links that block archiving (bulk delete skips these ids). */
  findDeleteBlockers?(
    tenant: string,
    ids: string[],
  ): Promise<Array<{ contactId: string; message: string }>>;
  /** Pre-purge FK restrict guard (includes soft-deleted students/faculty/obligations). */
  guardHardPurgeDependents?(tenant: string, ids: string[]): Promise<void>;
  findHardPurgeBlockers?(
    tenant: string,
    ids: string[],
  ): Promise<Array<{ contactId: string; message: string }>>;
  isAttachmentReferenced(
    tenant: string,
    url: string,
    alternateUrl?: string | null,
  ): Promise<boolean>;
}
