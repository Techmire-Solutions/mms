import { and, eq, gte, ilike, isNull, lte, or, sql, asc, desc } from "drizzle-orm";
import { messageLogs, contacts } from "@mms/db/schema";
import type { Message } from "@mms/contracts";
import { MESSAGE_LOGS_DEFAULT_PAGE_SIZE, toSqlSearchPattern } from "@mms/contracts";
import { withTenant } from "@mms/db/context";
import { logRowToRecord } from "./messagingLogsRepository.js";

/** Matches messagingLogsQuerySchema pageSize max — defensive for direct callers. */
const MESSAGE_LOGS_MAX_PAGE_SIZE = 100;

/**
 * Sortable columns for the history directory. The contract accepts
 * `sortField`/`sortDir`, so the repository must honour them — but only from this
 * allowlist, never an arbitrary client string.
 */
const MESSAGE_LOG_SORT_COLUMNS = {
  sentAt: messageLogs.sentAt,
  channel: messageLogs.channel,
  status: messageLogs.status,
  category: messageLogs.category,
  contactId: messageLogs.contactId,
  createdAt: messageLogs.createdAt,
} as const;

function resolveSortColumn(sortField: string | undefined) {
  if (sortField && sortField in MESSAGE_LOG_SORT_COLUMNS) {
    return MESSAGE_LOG_SORT_COLUMNS[sortField as keyof typeof MESSAGE_LOG_SORT_COLUMNS];
  }
  return messageLogs.sentAt;
}

export interface MessageLogsFilterQuery {
  channel?: string;
  category?: string;
  search?: string;
  status?: string;
  userId?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
  limit?: number;
  sortField?: string;
  sortDir?: "asc" | "desc" | "";
  includeDeleted?: boolean | string;
}

export interface MessageLogsPageResult {
  logs: Message[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

/** SQL-filtered message log list with pagination + total. */
export async function queryFilteredMessageLogs(
  workspaceSubdomain: string,
  query: MessageLogsFilterQuery = {},
): Promise<MessageLogsPageResult> {
  const subdomain = workspaceSubdomain?.trim().toLowerCase();
  const effectivePageSize =
    query.pageSize && query.pageSize > 0
      ? query.pageSize
      : query.limit && query.limit > 0
        ? query.limit
        : MESSAGE_LOGS_DEFAULT_PAGE_SIZE;
  const pageSize = Math.min(effectivePageSize, MESSAGE_LOGS_MAX_PAGE_SIZE);

  if (!subdomain) {
    return { logs: [], total: 0, page: 1, pageSize, hasMore: false };
  }

  const includeDeleted = query.includeDeleted === true;
  const page = Math.max(1, query.page ?? 1);
  const offset = (page - 1) * pageSize;

  return withTenant(subdomain, async (tx) => {
    const conditions = [eq(messageLogs.workspaceSubdomain, subdomain)];

    if (!includeDeleted) {
      conditions.push(isNull(messageLogs.deletedAt));
    }

    if (query.channel && query.channel !== "all") {
      conditions.push(eq(messageLogs.channel, query.channel));
    }

    if (query.category && query.category !== "all") {
      conditions.push(eq(messageLogs.category, query.category));
    }

    if (query.status && query.status !== "all") {
      conditions.push(eq(messageLogs.status, query.status));
    }

    if (query.userId?.trim()) {
      conditions.push(eq(messageLogs.userId, query.userId.trim()));
    }

    if (query.startDate?.trim()) {
      conditions.push(gte(messageLogs.sentAt, new Date(query.startDate.trim())));
    }

    if (query.endDate?.trim()) {
      const rawEnd = query.endDate.trim();
      const normalizedEnd = rawEnd.includes("T") ? rawEnd : `${rawEnd}T23:59:59.999Z`;
      conditions.push(lte(messageLogs.sentAt, new Date(normalizedEnd)));
    }

    if (query.search?.trim()) {
      const s = toSqlSearchPattern(query.search.trim());
      conditions.push(
        or(
          ilike(messageLogs.body, s),
          ilike(messageLogs.subject, s),
          ilike(messageLogs.contactId, s),
          sql`${messageLogs.contactId} IN (
            SELECT ${contacts.id} FROM ${contacts}
            WHERE ${contacts.workspaceSubdomain} = ${subdomain}
              AND ${contacts.deletedAt} IS NULL
              AND ${contacts.name} ILIKE ${s}
          )`,
        )!,
      );
    }

    const whereClause = and(...conditions);

    // `total` rides on the page query as a window, avoiding a second scan of
    // the (search-heavy) message_logs filter.
    const rowsWithTotal = await tx
      .select({
        __listTotal: sql<number>`count(*) over ()::int`,
        id: messageLogs.id,
        workspaceSubdomain: messageLogs.workspaceSubdomain,
        userId: messageLogs.userId,
        contactId: messageLogs.contactId,
        channel: messageLogs.channel,
        body: messageLogs.body,
        sentAt: messageLogs.sentAt,
        status: messageLogs.status,
        subject: messageLogs.subject,
        category: messageLogs.category,
        errorMessage: messageLogs.errorMessage,
        deletedAt: messageLogs.deletedAt,
        deletedBy: messageLogs.deletedBy,
        deletionReason: messageLogs.deletionReason,
        restoredAt: messageLogs.restoredAt,
        restoredBy: messageLogs.restoredBy,
        createdAt: messageLogs.createdAt,
        updatedAt: messageLogs.updatedAt,
      })
      .from(messageLogs)
      .where(whereClause)
      .orderBy(
        query.sortDir === "asc"
          ? asc(resolveSortColumn(query.sortField))
          : desc(resolveSortColumn(query.sortField)),
        desc(messageLogs.id),
      )
      .limit(pageSize)
      .offset(offset);

    let total = Number(
      (rowsWithTotal[0] as { __listTotal?: number } | undefined)?.__listTotal ?? 0,
    );
    if (rowsWithTotal.length === 0 && page > 1) {
      const countRows = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(messageLogs)
        .where(whereClause);
      total = Number(countRows[0]?.count ?? 0);
    }
    const logs = rowsWithTotal.map((row) => {
      const { __listTotal: _ignored, ...record } = row as Record<string, unknown>;
      return logRowToRecord(record as Parameters<typeof logRowToRecord>[0]);
    });

    return {
      logs,
      total,
      page,
      pageSize,
      hasMore: page * pageSize < total,
    };
  });
}

export interface MessagingMetricsFilterQuery {
  startDate?: string;
  endDate?: string;
}

/** SQL aggregate metrics for active (non-archived) message logs. */
export async function queryMessagingMetrics(
  workspaceSubdomain: string,
  filters: MessagingMetricsFilterQuery = {},
): Promise<{
  total: number;
  smsCount: number;
  whatsappCount: number;
  emailCount: number;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  skippedCount: number;
  queuedCount: number;
  successRate: number;
  categoryBreakdown: Record<string, number>;
}> {
  const subdomain = workspaceSubdomain?.trim().toLowerCase();
  if (!subdomain) {
    return {
      total: 0,
      smsCount: 0,
      whatsappCount: 0,
      emailCount: 0,
      sentCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      skippedCount: 0,
      queuedCount: 0,
      successRate: 100,
      categoryBreakdown: {
        general: 0,
        academic: 0,
        financial: 0,
        attendance: 0,
        emergency: 0,
      },
    };
  }
  const startDate = filters.startDate?.trim() || null;
  const rawEnd = filters.endDate?.trim() || null;
  const endDate = rawEnd ? (rawEnd.includes("T") ? rawEnd : `${rawEnd}T23:59:59.999Z`) : null;
  return withTenant(subdomain, async (tx) => {
    // Note: `delivered` is a valid terminal state (messageStatusSchema) but no
    // provider callback currently writes it — the campaign runner only persists
    // `sent`/`failed`. It is kept as a reserved bucket for future async delivery
    // reports, so `successRate` treats it as a success (delivered + sent).
    const result = await tx.execute(sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE channel = 'sms')::int AS sms_count,
        COUNT(*) FILTER (WHERE channel = 'whatsapp')::int AS whatsapp_count,
        COUNT(*) FILTER (WHERE channel = 'email')::int AS email_count,
        COUNT(*) FILTER (WHERE status = 'sent')::int AS sent_count,
        COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered_count,
        COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_count,
        COUNT(*) FILTER (WHERE status = 'skipped')::int AS skipped_count,
        COUNT(*) FILTER (WHERE status IN ('queued', 'sending'))::int AS queued_count,
        COUNT(*) FILTER (WHERE category = 'general')::int AS cat_general,
        COUNT(*) FILTER (WHERE category = 'academic')::int AS cat_academic,
        COUNT(*) FILTER (WHERE category = 'financial')::int AS cat_financial,
        COUNT(*) FILTER (WHERE category = 'attendance')::int AS cat_attendance,
        COUNT(*) FILTER (WHERE category = 'emergency')::int AS cat_emergency
      FROM message_logs
      WHERE workspace_subdomain = ${subdomain}
        AND deleted_at IS NULL
        AND (
          ${startDate}::text IS NULL
          OR sent_at >= ${startDate}::timestamptz
        )
        AND (
          ${endDate}::text IS NULL
          OR sent_at <= ${endDate}::timestamptz
        )
    `);

    const rows = ((result as { rows?: Record<string, unknown>[] }).rows ??
      (Array.isArray(result) ? result : [])) as Record<string, unknown>[];
    const row = (Array.isArray(rows) ? rows[0] : {}) ?? {};

    const num = (key: string): number => Number(row[key] ?? 0) || 0;
    const total = num("total");
    const sentCount = num("sent_count");
    const deliveredCount = num("delivered_count");
    const failedCount = num("failed_count");
    const successfulTotal = sentCount + deliveredCount;
    // Attempted = rows that reached a delivery outcome (queued/sending/skipped
    // are not attempts and must not dilute the rate).
    const attemptedTotal = successfulTotal + failedCount;

    return {
      total,
      smsCount: num("sms_count"),
      whatsappCount: num("whatsapp_count"),
      emailCount: num("email_count"),
      sentCount,
      deliveredCount,
      failedCount,
      skippedCount: num("skipped_count"),
      queuedCount: num("queued_count"),
      // Rate over attempted rows only: a queued/sending or skipped row has no
      // delivery outcome yet (skipped means no address on file), so counting it
      // as a failure reported 0% for a campaign that simply had not started.
      successRate: attemptedTotal > 0 ? Math.round((successfulTotal / attemptedTotal) * 100) : 100,
      categoryBreakdown: {
        general: num("cat_general"),
        academic: num("cat_academic"),
        financial: num("cat_financial"),
        attendance: num("cat_attendance"),
        emergency: num("cat_emergency"),
      },
    };
  });
}
