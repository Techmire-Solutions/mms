import { and, eq, isNull, notInArray, sql, type SQL } from "drizzle-orm";
import { dedupeTrimmedIds, type Contact } from "@mms/contracts";
import { contacts, contactPhones, contactEmails } from "@mms/db/schema";

import { withTenantRead } from "@mms/db/context";
import { phoneComparisonKeySql } from "./contactRepositoryDuplicateSql.js";
import { hydrateContactsList } from "./contactRepositoryCore.js";

export interface ContactUniqueLookupValues {
  /** Digits-only phone numbers to match against contact_phones / scalar phone. */
  phoneDigits: string[];
  /** Lowercased email addresses to match against contact_emails / scalar email. */
  emails: string[];
  /** Scalar unique fields: typed column text equality after lower(trim). */
  scalars: Array<{ fieldKey: string; normalized: string }>;
  /** Lowercased full names for name-only import matching. */
  names?: string[];
}

import {
  scalarFieldSql,
  findExistingNormalizedContactNames,
} from "./contactRepositoryLookupSql.js";

export { findExistingNormalizedContactNames };

/**
 * Active contacts that may collide on any of the candidate unique values.
 * Scoped SQL lookup — avoids loading the full tenant for uniqueness checks.
 */
export async function findActiveContactsMatchingUniqueValues(
  tenant: string,
  values: ContactUniqueLookupValues,
  excludeIds: Array<string | number> = [],
): Promise<Contact[]> {
  const phoneDigits = dedupeTrimmedIds(values.phoneDigits);
  const emails: string[] = [];
  const seenEmails = new Set<string>();
  for (let i = 0; i < values.emails.length; i++) {
    const raw = values.emails[i];
    if (!raw) continue;
    const lower = raw.trim().toLowerCase();
    if (lower && !seenEmails.has(lower)) {
      seenEmails.add(lower);
      emails.push(lower);
    }
  }
  const scalars: Array<{ fieldKey: string; normalized: string }> = [];
  for (let i = 0; i < values.scalars.length; i++) {
    const entry = values.scalars[i];
    if (entry && entry.fieldKey.trim() && entry.normalized.trim()) {
      scalars.push(entry);
    }
  }
  const names: string[] = [];
  const seenNames = new Set<string>();
  for (const raw of values.names ?? []) {
    const lower = raw?.trim().toLowerCase();
    if (lower && !seenNames.has(lower)) {
      seenNames.add(lower);
      names.push(lower);
    }
  }
  if (
    phoneDigits.length === 0 &&
    emails.length === 0 &&
    scalars.length === 0 &&
    names.length === 0
  ) {
    return [];
  }

  const subdomain = tenant.trim().toLowerCase();
  const excluded = dedupeTrimmedIds(excludeIds);
  const matchClauses: SQL[] = [];

  if (names.length > 0) {
    matchClauses.push(
      sql`lower(trim(COALESCE(${contacts.name}, ''))) IN (${sql.join(
        names.map((name) => sql`${name}`),
        sql`, `,
      )})`,
    );
  }

  if (phoneDigits.length > 0) {
    // The second clause finds rows saved before numbers were normalized ("0300…", no or repeated
    // country code). It is only a pre-filter: callers compare the full E.164 number.
    matchClauses.push(sql`(
      EXISTS (
        SELECT 1
        FROM ${contactPhones} p
        WHERE p.workspace_subdomain = ${contacts.workspaceSubdomain}
          AND p.contact_id = ${contacts.id}
          AND regexp_replace(
            CASE
              WHEN NULLIF(trim(p.number), '') LIKE '+%'
                THEN trim(p.number)
              ELSE concat_ws(
                '',
                NULLIF(trim(p.country_code), ''),
                NULLIF(trim(p.number), '')
              )
            END,
            '[^0-9]',
            '',
            'g'
          ) IN (${sql.join(
            phoneDigits.map((digit) => sql`${digit}`),
            sql`, `,
          )})
      )
      OR EXISTS (
        SELECT 1
        FROM ${contactPhones} p
        WHERE p.workspace_subdomain = ${contacts.workspaceSubdomain}
          AND p.contact_id = ${contacts.id}
          AND ${phoneComparisonKeySql(sql`p.number`)} IN (${sql.join(
            phoneDigits.map((digit) => sql`${digit.slice(-10)}`),
            sql`, `,
          )})
      )
    )`);
  }

  if (emails.length > 0) {
    matchClauses.push(sql`(
      EXISTS (
        SELECT 1
        FROM ${contactEmails} e
        WHERE e.workspace_subdomain = ${contacts.workspaceSubdomain}
          AND e.contact_id = ${contacts.id}
          AND lower(trim(COALESCE(e.address, '')))
            IN (${sql.join(
              emails.map((email) => sql`${email}`),
              sql`, `,
            )})
      )
    )`);
  }

  for (const scalar of scalars) {
    matchClauses.push(sql`(${scalarFieldSql(scalar.fieldKey)} = ${scalar.normalized})`);
  }

  const whereParts: SQL[] = [
    eq(contacts.workspaceSubdomain, subdomain),
    isNull(contacts.deletedAt),
    sql`(${sql.join(matchClauses, sql` OR `)})`,
  ];
  if (excluded.length > 0) {
    whereParts.push(notInArray(contacts.id, excluded));
  }

  return withTenantRead(subdomain, async (tx) => {
    if (typeof tx?.select !== "function") return [];
    const rows = await tx
      .select({
        id: contacts.id,
        workspaceSubdomain: contacts.workspaceSubdomain,
        firstName: contacts.firstName,
        lastName: contacts.lastName,
        fatherName: contacts.fatherName,
        name: contacts.name,
        gender: contacts.gender,
        dob: contacts.dob,
        cnic: contacts.cnic,
        isSyed: contacts.isSyed,
        avatar: contacts.avatar,
        notes: contacts.notes,
        whatsappStatus: contacts.whatsappStatus,
        lastCheckedAt: contacts.lastCheckedAt,
        aiSummary: contacts.aiSummary,
        deletedAt: contacts.deletedAt,
        deletedBy: contacts.deletedBy,
        deletionReason: contacts.deletionReason,
        restoredAt: contacts.restoredAt,
        restoredBy: contacts.restoredBy,
        deletedWithCascade: contacts.deletedWithCascade,
        createdAt: contacts.createdAt,
        updatedAt: contacts.updatedAt,
        createdBy: contacts.createdBy,
        updatedBy: contacts.updatedBy,
      })
      .from(contacts)
      .where(and(...whereParts));
    return hydrateContactsList(tx, subdomain, rows);
  });
}
