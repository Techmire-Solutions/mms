import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import {
  SESSION_SORT_FIELDS as SHARED_SESSION_SORT_FIELDS,
  dedupeTrimmedIds,
  isQueryFlagTrue,
  normalizeSessionStatusFilter,
  toEscapedSqlSearchPattern,
  type SessionsCommandMetricsSnapshot,
  type SessionsListPageResult,
  type SessionsListQuery,
} from "@mms/contracts";
import { sessions } from "@mms/db/schema";
import { withTenantRead } from "@mms/db/context";
import { runListPage } from "@mms/db";
import { findSessionsPageSummariesByIds, findSessionsSummaryByIds } from "./sessionRepository.js";
import { enrollmentHoldsSeatSql } from "./enrollmentSeatSql.js";
import { workspaceTodayIso } from "@mms/be-core/datetime";
import { sessionTypeSql } from "@mms/db";

export const SESSION_SORT_FIELDS = new Set<string>(SHARED_SESSION_SORT_FIELDS);

function buildSearchSql(search: string): SQL | null {
  const normalized = search.trim();
  if (!normalized) return null;
  const pattern = toEscapedSqlSearchPattern(normalized);
  return or(
    ilike(sessions.name, pattern),
    ilike(sessionTypeSql, pattern),
    ilike(sessions.description, pattern),
  )!;
}

function buildOrderBy(
  sortField: string | undefined,
  sortDir: "asc" | "desc" | "" | undefined,
): SQL {
  const dir = sortDir === "desc" ? "desc" : "asc";
  const field = sortField?.trim();
  if (!field || !SESSION_SORT_FIELDS.has(field)) {
    return sql`${sessions.id} asc`;
  }
  if (field === "updatedAt") {
    return dir === "desc"
      ? sql`${sessions.updatedAt} desc nulls last`
      : sql`${sessions.updatedAt} asc nulls last`;
  }
  if (field === "name") {
    return dir === "desc" ? desc(sessions.name) : asc(sessions.name);
  }
  if (field === "status") {
    return dir === "desc" ? desc(sessions.status) : asc(sessions.status);
  }
  if (field === "type") {
    return dir === "desc" ? desc(sessionTypeSql) : asc(sessionTypeSql);
  }
  if (field === "baseFee") {
    return dir === "desc" ? desc(sessions.baseFee) : asc(sessions.baseFee);
  }
  if (field === "startDate") {
    return dir === "desc" ? desc(sessions.startDate) : asc(sessions.startDate);
  }
  if (field === "endDate") {
    return dir === "desc" ? desc(sessions.endDate) : asc(sessions.endDate);
  }
  if (field === "createdAt") {
    return dir === "desc" ? desc(sessions.createdAt) : asc(sessions.createdAt);
  }
  return sql`${sessions.id} asc`;
}

function buildListConditions(subdomain: string, query: SessionsListQuery): SQL[] {
  const conditions: SQL[] = [eq(sessions.workspaceSubdomain, subdomain)];

  if (isQueryFlagTrue(query.includeDeleted)) {
    conditions.push(isNotNull(sessions.deletedAt));
  } else {
    conditions.push(isNull(sessions.deletedAt));
  }

  const statuses = normalizeSessionStatusFilter(query.status);
  if (statuses.length > 0) {
    conditions.push(inArray(sessions.status, statuses));
  }

  const rawTypes = dedupeTrimmedIds(query.type);
  if (rawTypes.length > 0) {
    const types = rawTypes.map((type) => type.toLowerCase());
    conditions.push(inArray(sql`lower(${sessionTypeSql})`, types));
  }

  const search = query.search?.trim();
  if (search) {
    const searchSql = buildSearchSql(search);
    if (searchSql) conditions.push(searchSql);
  }

  return conditions;
}

/**
 * SQL-filtered sessions Work list page (typed columns & relations).
 * includeDeleted → deleted-only (Work trash parity).
 */
export async function listSessionsPage(
  tenant: string,
  query: SessionsListQuery & { afterId?: string; skipCount?: boolean },
): Promise<SessionsListPageResult & { nextCursor?: string }> {
  const subdomain = tenant.trim().toLowerCase();

  return withTenantRead(subdomain, async (tx) => {
    const result = await runListPage(tx, sessions, {
      conditions: buildListConditions(subdomain, query),
      orderBy: buildOrderBy(query.sortField, query.sortDir),
      columns: { id: sessions.id },
      page: query.page,
      limit: query.limit,
      afterId: query.afterId,
      skipCount: query.skipCount,
      defaultPageSize: 12,
      rowMapper: (row: any) => row as typeof sessions.$inferSelect,
    });

    if (result.items.length === 0) {
      return {
        sessions: [],
        total: result.total,
        page: result.page,
        limit: result.limit,
        hasMore: false,
      };
    }

    const ids = result.items.map((r: any) => r.id);
    // `summary` keeps session metadata + class counts but skips section hydration (the Work table
    // never renders sections; the detail endpoint loads the full record).
    const hydratedSessions =
      query.view === "summary"
        ? await findSessionsPageSummariesByIds(subdomain, ids)
        : await findSessionsSummaryByIds(subdomain, ids);

    // Preserve order from pagination query
    const sessionMap = new Map(hydratedSessions.map((s) => [s.id, s]));
    const ordered: typeof hydratedSessions = [];
    for (let i = 0; i < ids.length; i++) {
      const s = sessionMap.get(ids[i]);
      if (s) ordered.push(s);
    }

    return {
      sessions: ordered,
      total: result.total,
      page: result.page,
      limit: result.limit,
      hasMore: result.hasMore,
      ...(result.nextCursor ? { nextCursor: result.nextCursor } : {}),
    };
  });
}

export async function countSessionsActive(tenant: string): Promise<number> {
  const subdomain = tenant.trim().toLowerCase();
  return withTenantRead(subdomain, async (tx) => {
    const rows = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(sessions)
      .where(and(eq(sessions.workspaceSubdomain, subdomain), isNull(sessions.deletedAt)));
    return Number(rows[0]?.count ?? 0);
  });
}

/** SQL aggregates for Sessions command-centre metrics (active rows only). */
export async function aggregateSessionsCommandMetrics(
  tenant: string,
): Promise<SessionsCommandMetricsSnapshot> {
  const subdomain = tenant.trim().toLowerCase();
  const todayIso = await workspaceTodayIso(subdomain);
  return withTenantRead(subdomain, async (tx) => {
    const result = await tx.execute(sql`
      SELECT
        COUNT(*)::int AS total,
        -- Lifecycle buckets (migration 0169): active = in progress, upcoming = draft or open.
        COUNT(*) FILTER (WHERE s.status = 'in_progress')::int AS active,
        COUNT(*) FILTER (WHERE s.status IN ('draft', 'open'))::int AS upcoming,
        COUNT(*) FILTER (WHERE lower(s.status) = 'completed')::int AS completed,
        COUNT(*) FILTER (WHERE lower(s.status) = 'cancelled')::int AS cancelled,
        COALESCE(SUM(cls.total_enrolled), 0)::int AS total_enrolled,
        COALESCE(SUM(cls.total_capacity), 0)::int AS total_capacity,
        COALESCE(SUM(cls.class_count), 0)::int AS total_classes,
        COUNT(*) FILTER (WHERE
          s.start_date >= (${todayIso}::date - INTERVAL '6 days')
          AND s.start_date <= ${todayIso}::date
        )::int AS sessions_this_week,
        COUNT(*) FILTER (WHERE
          s.start_date >= (${todayIso}::date - INTERVAL '13 days')
          AND s.start_date <= (${todayIso}::date - INTERVAL '7 days')
        )::int AS sessions_last_week
      FROM sessions s
      LEFT JOIN LATERAL (
        SELECT
          SUM(ce.enrolled)::int AS total_enrolled,
          SUM(c.capacity)::int AS total_capacity,
          COUNT(*)::int AS class_count
        FROM session_classes c
        CROSS JOIN LATERAL (
          SELECT count(*)::int AS enrolled FROM enrollments e
          WHERE e.workspace_subdomain = c.workspace_subdomain AND e.session_id = c.session_id
            AND e.class_id = c.id AND e.deleted_at IS NULL AND ${enrollmentHoldsSeatSql("e")}
        ) ce
        WHERE c.workspace_subdomain = s.workspace_subdomain
          AND c.session_id = s.id
      ) cls ON true
      WHERE s.workspace_subdomain = ${subdomain}
        AND s.deleted_at IS NULL
    `);

    const rows = ((result as { rows?: Record<string, unknown>[] }).rows ??
      (Array.isArray(result) ? result : [])) as Record<string, unknown>[];
    const row = (Array.isArray(rows) ? rows[0] : {}) ?? {};

    const num = (k: string): number => Number(row[k] ?? 0) || 0;

    /**
     * Today's class time windows. The dashboard banner used to call the whole
     * sessions report-aggregates endpoint (capacity/trends/completion) just to
     * build a two-time string; the summary now ships the small list instead.
     */
    const timesResult = await tx.execute(sql`
      SELECT DISTINCT (tt.start_time || ' - ' || tt.end_time) AS time
      FROM sessions s
      INNER JOIN session_classes c
        ON c.workspace_subdomain = s.workspace_subdomain
        AND c.session_id = s.id
      INNER JOIN LATERAL (
        SELECT min(p.start_time) AS start_time, max(p.end_time) AS end_time
        FROM session_class_timetables t
        INNER JOIN session_class_timetable_periods p
          ON p.workspace_subdomain = t.workspace_subdomain
          AND p.timetable_id = t.id
        WHERE t.workspace_subdomain = s.workspace_subdomain
          AND t.session_class_id = c.id
          AND t.date = ${todayIso}::date
      ) tt ON tt.start_time IS NOT NULL AND tt.end_time IS NOT NULL
      WHERE s.workspace_subdomain = ${subdomain}
        AND s.deleted_at IS NULL
        AND s.status = 'in_progress'
      ORDER BY time ASC
    `);
    const timeRows = ((timesResult as { rows?: Record<string, unknown>[] }).rows ??
      (Array.isArray(timesResult) ? timesResult : [])) as Record<string, unknown>[];
    const todaySessionTimes = timeRows
      .map((timeRow) => String(timeRow.time ?? "").trim())
      .filter((value) => value.length > 0);

    return {
      total: num("total"),
      active: num("active"),
      upcoming: num("upcoming"),
      completed: num("completed"),
      cancelled: num("cancelled"),
      totalEnrolled: num("total_enrolled"),
      totalCapacity: num("total_capacity"),
      totalClasses: num("total_classes"),
      sessionsThisWeek: num("sessions_this_week"),
      sessionsLastWeek: num("sessions_last_week"),
      todaySessionTimes,
    };
  });
}
