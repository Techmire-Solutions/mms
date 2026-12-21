import { and, eq, inArray, isNotNull, isNull, ne, sql, type SQL } from "drizzle-orm";
import { students, contacts, contactEmails } from "@mms/db/schema";
import { withTenantRead } from "@mms/db/context";
import { studentRowToRecord } from "./studentRepositoryMappers.js";
import { enableIncludeDeleted } from "@mms/db/soft-delete";
import { STUDENT_COLUMNS } from "./studentRepositoryColumns.js";
import { resolveGrYear } from "./studentRepositorySequence.js";
import { studentScopeExistsSql } from "./studentScopeSql.js";

export async function listStudentLinkedContactIdsSql(
  tenant: string,
  excludeStudentId?: string,
  onlyContactIds?: string[],
): Promise<Array<string | number>> {
  const subdomain = tenant.trim().toLowerCase();
  const candidateIds = [
    ...new Set((onlyContactIds ?? []).map((id) => String(id).trim()).filter(Boolean)),
  ];
  // A bounded candidate set that is empty means "no candidate can conflict" — skip the query
  // instead of falling back to the unbounded workspace scan.
  if (onlyContactIds && candidateIds.length === 0) return [];
  return withTenantRead(subdomain, async (tx) => {
    const conditions: SQL[] = [
      eq(students.workspaceSubdomain, subdomain),
      isNull(students.deletedAt),
    ];
    if (excludeStudentId?.trim()) {
      conditions.push(ne(students.id, excludeStudentId.trim()));
    }
    if (candidateIds.length > 0) {
      conditions.push(inArray(students.contactId, candidateIds));
    }
    const rows = await tx
      .select({
        contactId: students.contactId,
      })
      .from(students)
      .where(and(...conditions));
    return rows.map((row) => row.contactId).filter((id): id is string => Boolean(id && id.trim()));
  });
}

export async function countStudentsForNextGrNumber(
  tenant: string,
  regDate: string,
  restartAnnually: boolean,
): Promise<number> {
  const subdomain = tenant.trim().toLowerCase();
  const year = resolveGrYear(regDate);
  return withTenantRead(subdomain, async (tx) => {
    await enableIncludeDeleted(tx);
    const base = eq(students.workspaceSubdomain, subdomain);
    if (!restartAnnually) {
      const rows = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(students)
        .where(base);
      return Number(rows[0]?.count ?? 0);
    }
    const yearStr = String(year);
    const rows = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(students)
      .where(
        and(
          base,
          sql`(
            extract(year from ${students.registeredDate}) = ${year}
            OR COALESCE(${students.grNumber}, '') LIKE ${`%${yearStr}%`}
          )`,
        ),
      );
    return Number(rows[0]?.count ?? 0);
  });
}

/** A saved student a registration would duplicate, and which rule matched. */
export interface StudentRegistrationConflictMatch {
  reason: "contact" | "email" | "nameDob" | "grNumber";
  studentId: string;
}

/** First registration conflict reason (see `findStudentRegistrationConflictMatchSql`). */
export async function findStudentRegistrationConflictSql(
  tenant: string,
  input: Parameters<typeof findStudentRegistrationConflictMatchSql>[1],
  options?: { scopedSectionIds?: string[] },
): Promise<"contact" | "email" | "nameDob" | "grNumber" | null> {
  return (await findStudentRegistrationConflictMatchSql(tenant, input, options))?.reason ?? null;
}

export async function findStudentRegistrationConflictMatchSql(
  tenant: string,
  input: {
    excludeId?: string;
    contactId?: string | number;
    email?: string;
    name?: string;
    dob?: string;
    grNumber?: string;
  },
  options?: { scopedSectionIds?: string[] },
): Promise<StudentRegistrationConflictMatch | null> {
  const subdomain = tenant.trim().toLowerCase();
  return withTenantRead(subdomain, async (tx) => {
    const exclude = input.excludeId?.trim();
    const baseConditions: SQL[] = [
      eq(students.workspaceSubdomain, subdomain),
      isNull(students.deletedAt),
    ];
    if (exclude) baseConditions.push(ne(students.id, exclude));
    if (options?.scopedSectionIds) {
      // A section-limited caller must not learn that an out-of-section student exists.
      baseConditions.push(studentScopeExistsSql(subdomain, options.scopedSectionIds));
    }

    if (input.contactId != null && String(input.contactId).trim() !== "") {
      const contactId = String(input.contactId).trim();
      const rows = await tx
        .select({ id: students.id })
        .from(students)
        .where(and(...baseConditions, eq(students.contactId, contactId)))
        .limit(1);
      if (rows[0]) return { reason: "contact", studentId: String(rows[0].id) };
    }

    const email = input.email?.trim().toLowerCase();
    if (email) {
      const rows = await tx
        .select({ id: students.id })
        .from(students)
        .where(
          and(
            ...baseConditions,
            sql`EXISTS (
              SELECT 1 FROM ${contactEmails} ce
              WHERE ce.workspace_subdomain = ${students.workspaceSubdomain}
                AND ce.contact_id = ${students.contactId}
                AND lower(trim(COALESCE(ce.address, ''))) = ${email}
            )`,
          ),
        )
        .limit(1);
      if (rows[0]) return { reason: "email", studentId: String(rows[0].id) };
    }

    const grNumber = input.grNumber?.trim().toLowerCase();
    if (grNumber) {
      const rows = await tx
        .select({ id: students.id })
        .from(students)
        .where(
          and(
            ...baseConditions,
            isNotNull(students.grNumber),
            sql`lower(btrim(${students.grNumber})) = ${grNumber}`,
          ),
        )
        .limit(1);
      if (rows[0]) return { reason: "grNumber", studentId: String(rows[0].id) };
    }

    const name = input.name?.trim().toLowerCase();
    const dob = input.dob?.trim();
    if (name && dob) {
      const rows = await tx
        .select({ id: students.id })
        .from(students)
        .where(
          and(
            ...baseConditions,
            sql`EXISTS (
              SELECT 1 FROM ${contacts} c
              WHERE c.workspace_subdomain = ${students.workspaceSubdomain}
                AND c.id = ${students.contactId}
                AND (
                  lower(trim(COALESCE(c.name, ''))) = ${name}
                  OR lower(trim(concat_ws(' ', c.first_name, c.last_name))) = ${name}
                )
                AND c.dob::text = ${dob}
            )`,
          ),
        )
        .limit(1);
      if (rows[0]) return { reason: "nameDob", studentId: String(rows[0].id) };
    }

    return null;
  });
}

/**
 * Finds a soft-deleted student whose `contact_id` matches (re-registration
 * restore-on-create probe). Only deleted rows are candidates so an active
 * duplicate is never accidentally restored.
 */
export async function findSoftDeletedStudentByContactIdSql(
  tenant: string,
  contactId: string,
): Promise<ReturnType<typeof studentRowToRecord> | null> {
  const subdomain = tenant.trim().toLowerCase();
  const trimmedContactId = contactId.trim();
  if (!trimmedContactId) return null;
  return withTenantRead(subdomain, async (tx) => {
    await enableIncludeDeleted(tx);
    const rows = await tx
      .select(STUDENT_COLUMNS)
      .from(students)
      .where(
        and(
          eq(students.workspaceSubdomain, subdomain),
          eq(students.contactId, trimmedContactId),
          isNotNull(students.deletedAt),
        ),
      )
      .limit(1);
    const row = rows[0];
    return row ? studentRowToRecord(row) : null;
  });
}
