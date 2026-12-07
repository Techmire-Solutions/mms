import { and, eq, sql } from "drizzle-orm";
import type { StudentsListPageResult, StudentsListQuery } from "@mms/contracts";
import { isQueryFlagTrue } from "@mms/contracts";
import { students, contacts } from "@mms/db/schema";
import { withTenantRead } from "@mms/db/context";
import { enableIncludeDeleted } from "@mms/db/soft-delete";
import { hydrateStudentsList } from "./studentRepository.js";
import { buildListConditions, buildOrderBy } from "./studentRepositoryListQuery.js";
import { STUDENT_COLUMNS_LIST } from "./studentRepositoryColumns.js";

/**
 * SQL-filtered students Work list page (typed deleted_at + relational filters).
 * includeDeleted → deleted-only (Contacts trash parity).
 */
export async function listStudentsPage(
  tenant: string,
  query: StudentsListQuery & { afterId?: string; skipCount?: boolean },
): Promise<StudentsListPageResult & { nextCursor?: string }> {
  const subdomain = tenant.trim().toLowerCase();
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(Math.max(1, query.limit ?? 50), 500);
  const isCursorPaging = Boolean(query.afterId?.trim());
  const offset = isCursorPaging ? 0 : (page - 1) * limit;
  const includeDeleted = isQueryFlagTrue(query.includeDeleted);

  return withTenantRead(subdomain, async (tx) => {
    if (includeDeleted) await enableIncludeDeleted(tx);
    const needsContactsJoin = Boolean(
      query.gender?.trim() ||
      query.search?.trim() ||
      (!isCursorPaging &&
        query.sortField &&
        ["name", "gender", "dob"].includes(query.sortField.trim())),
    );
    const conditions = buildListConditions(subdomain, query, needsContactsJoin);
    const baseWhereClause = and(...conditions);
    if (isCursorPaging) {
      conditions.push(sql`${students.id} > ${query.afterId!.trim()}`);
    }
    const whereClause = and(...conditions);
    // Keyset paging is id-ordered by contract: the cursor is a bare `id`, so any other order would
    // make `id > afterId` skip or repeat rows. Offset paging (the only mode the Work directory and
    // exports use today) honours `sortField`/`sortDir`; a sort-aware cursor needs a composite
    // cursor and is intentionally out of scope.
    const effectiveOrderBy = isCursorPaging
      ? sql`${students.id} asc`
      : buildOrderBy(query.sortField, query.sortDir, needsContactsJoin);

    const countTotal = async (): Promise<number> =>
      needsContactsJoin
        ? Number(
            (
              await tx
                .select({ count: sql<number>`count(*)::int` })
                .from(students)
                .leftJoin(
                  contacts,
                  and(
                    eq(contacts.workspaceSubdomain, students.workspaceSubdomain),
                    eq(contacts.id, students.contactId),
                  ),
                )
                .where(baseWhereClause)
            )[0]?.count ?? 0,
          )
        : Number(
            (
              await tx
                .select({ count: sql<number>`count(*)::int` })
                .from(students)
                .where(baseWhereClause)
            )[0]?.count ?? 0,
          );

    // Page-based reads derive `total` from a window over the same filtered set
    // instead of a second count scan; cursor reads stay count-free/page-relative.
    let total = 0;
    if (isCursorPaging && !query.skipCount) total = await countTotal();
    const pageProjection =
      !isCursorPaging && !query.skipCount
        ? { ...STUDENT_COLUMNS_LIST, __listTotal: sql<number>`count(*) over ()::int` }
        : STUDENT_COLUMNS_LIST;

    const pageRows = needsContactsJoin
      ? await tx
          // STUDENT_COLUMNS_LIST omits `notes` to reduce bandwidth on list pages.
          .select(pageProjection)
          .from(students)
          .leftJoin(
            contacts,
            and(
              eq(contacts.workspaceSubdomain, students.workspaceSubdomain),
              eq(contacts.id, students.contactId),
            ),
          )
          .where(whereClause)
          .orderBy(effectiveOrderBy)
          .limit(limit)
          .offset(offset)
      : await tx
          .select(pageProjection)
          .from(students)
          .where(whereClause)
          .orderBy(effectiveOrderBy)
          .limit(limit)
          .offset(offset);

    if (!isCursorPaging && !query.skipCount) {
      total = Number((pageRows[0] as { __listTotal?: number } | undefined)?.__listTotal ?? 0);
      if (pageRows.length === 0 && page > 1) total = await countTotal();
    }
    const rows = pageRows.map((row) => {
      const { __listTotal: _ignored, ...studentRow } = row as Record<string, unknown>;
      return studentRow as (typeof pageRows)[number];
    });

    const hydratedStudents = await hydrateStudentsList(tx, subdomain, rows);
    // Mirrors `listPageHelper.ts` exactly: with `skipCount` there is no count to compare
    // against, so page fullness is the only signal. Keying `hasMore` on `total` alone made
    // every count-free walk (the CSV/XLSX export pager) stop after its first page.
    const hasMore =
      isCursorPaging || query.skipCount ? rows.length === limit : page * limit < total;
    const lastRow = rows[rows.length - 1];
    const nextCursor = isCursorPaging && hasMore && lastRow ? lastRow.id : undefined;

    return {
      students: hydratedStudents,
      total,
      page,
      limit,
      hasMore,
      ...(nextCursor ? { nextCursor } : {}),
    };
  });
}
