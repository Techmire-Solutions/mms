import { sql } from "drizzle-orm";
import type { SessionMessageAudience, SessionMessageRecipient } from "@mms/contracts";
import { withTenantRead } from "@mms/db/context";
import { enrollmentHoldsSeatSql } from "./enrollmentSeatSql.js";

/**
 * Lean messaging recipients for one session audience.
 *
 * Recipients are the related **contacts** (faculty employment contact / student contact) with
 * their primary phone and email, because that is what the message composer dispatches to. Only
 * contacts reachable on at least one channel are returned; the composer applies the per-channel
 * address check again.
 */

const PRIMARY_PHONE = sql`LEFT JOIN LATERAL (
  SELECT cp.number
    FROM contact_phones cp
   WHERE cp.workspace_subdomain = c.workspace_subdomain AND cp.contact_id = c.id
   ORDER BY cp.is_primary DESC, cp.sort_order ASC, cp.created_at ASC
   LIMIT 1
) ph ON true`;

const PRIMARY_EMAIL = sql`LEFT JOIN LATERAL (
  SELECT ce.address
    FROM contact_emails ce
   WHERE ce.workspace_subdomain = c.workspace_subdomain AND ce.contact_id = c.id
   ORDER BY ce.is_primary DESC, ce.sort_order ASC, ce.created_at ASC
   LIMIT 1
) em ON true`;

const ADDRESSABLE = sql`(COALESCE(ph.number, '') <> '' OR COALESCE(em.address, '') <> '')`;

type RecipientRow = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
};

function toRecipient(row: RecipientRow): SessionMessageRecipient {
  const email = row.email?.trim();
  return {
    id: String(row.id),
    name: row.name?.trim() || String(row.id),
    phone: row.phone?.trim() || "",
    ...(email ? { email } : {}),
  };
}

/** Audience → SQL. Every query is tenant-scoped and returns one row per reachable contact. */
async function queryRecipients(
  subdomain: string,
  sessionId: string,
  audience: SessionMessageAudience,
  today: string,
): Promise<SessionMessageRecipient[]> {
  return withTenantRead(subdomain, async (tx) => {
    const query =
      audience === "faculty"
        ? sql`
            SELECT DISTINCT c.id AS "id", c.name AS "name",
                   COALESCE(ph.number, '') AS "phone", COALESCE(em.address, '') AS "email"
              FROM session_faculty sf
              JOIN faculty f
                ON f.workspace_subdomain = sf.workspace_subdomain AND f.id = sf.faculty_id
               AND f.deleted_at IS NULL
              JOIN faculty_employments fe
                ON fe.workspace_subdomain = f.workspace_subdomain AND fe.id = f.employment_id
               AND fe.deleted_at IS NULL
              JOIN contacts c
                ON c.workspace_subdomain = fe.workspace_subdomain AND c.id = fe.contact_id
               AND c.deleted_at IS NULL
              ${PRIMARY_PHONE}
              ${PRIMARY_EMAIL}
             WHERE sf.workspace_subdomain = ${subdomain}
               AND sf.session_id = ${sessionId}
               AND sf.status = 'active'
               AND ${ADDRESSABLE}
             ORDER BY c.name ASC, c.id ASC
          `
        : audience === "students"
          ? sql`
              SELECT DISTINCT c.id AS "id", c.name AS "name",
                     COALESCE(ph.number, '') AS "phone", COALESCE(em.address, '') AS "email"
                FROM enrollments e
                JOIN students s
                  ON s.workspace_subdomain = e.workspace_subdomain AND s.id = e.student_id
                 AND s.deleted_at IS NULL
                JOIN contacts c
                  ON c.workspace_subdomain = s.workspace_subdomain AND c.id = s.contact_id
                 AND c.deleted_at IS NULL
                ${PRIMARY_PHONE}
                ${PRIMARY_EMAIL}
               WHERE e.workspace_subdomain = ${subdomain}
                 AND e.session_id = ${sessionId}
                 AND e.deleted_at IS NULL
                 AND ${enrollmentHoldsSeatSql("e")}
                 AND ${ADDRESSABLE}
               ORDER BY c.name ASC, c.id ASC
            `
          : sql`
              WITH session_teachers AS (
                SELECT sc.faculty_id AS faculty_id
                  FROM session_classes sc
                 WHERE sc.workspace_subdomain = ${subdomain} AND sc.session_id = ${sessionId}
                   AND sc.faculty_id IS NOT NULL
                UNION
                SELECT a.faculty_id
                  FROM section_staff_assignments a
                  JOIN session_class_sections sec
                    ON sec.workspace_subdomain = a.workspace_subdomain AND sec.id = a.section_id
                 WHERE a.workspace_subdomain = ${subdomain} AND sec.session_id = ${sessionId}
                   AND a.deleted_at IS NULL
                   AND (a.end_on IS NULL OR a.end_on >= ${today}::date)
                UNION
                SELECT p.faculty_id
                  FROM session_class_timetable_periods p
                  JOIN session_class_timetables t
                    ON t.workspace_subdomain = p.workspace_subdomain AND t.id = p.timetable_id
                  JOIN session_classes sc
                    ON sc.workspace_subdomain = t.workspace_subdomain
                   AND sc.id = t.session_class_id
                 WHERE p.workspace_subdomain = ${subdomain} AND sc.session_id = ${sessionId}
                   AND p.faculty_id IS NOT NULL
                UNION
                SELECT ps.faculty_id
                  FROM session_class_timetable_period_staff ps
                  JOIN session_class_timetable_periods p
                    ON p.workspace_subdomain = ps.workspace_subdomain AND p.id = ps.period_id
                  JOIN session_class_timetables t
                    ON t.workspace_subdomain = p.workspace_subdomain AND t.id = p.timetable_id
                  JOIN session_classes sc
                    ON sc.workspace_subdomain = t.workspace_subdomain
                   AND sc.id = t.session_class_id
                 WHERE ps.workspace_subdomain = ${subdomain} AND sc.session_id = ${sessionId}
              )
              SELECT DISTINCT c.id AS "id", c.name AS "name",
                     COALESCE(ph.number, '') AS "phone", COALESCE(em.address, '') AS "email"
                FROM session_teachers st
                JOIN faculty f
                  ON f.workspace_subdomain = ${subdomain} AND f.id = st.faculty_id
                 AND f.deleted_at IS NULL
                JOIN faculty_employments fe
                  ON fe.workspace_subdomain = f.workspace_subdomain AND fe.id = f.employment_id
                 AND fe.deleted_at IS NULL
                JOIN contacts c
                  ON c.workspace_subdomain = fe.workspace_subdomain AND c.id = fe.contact_id
                 AND c.deleted_at IS NULL
                ${PRIMARY_PHONE}
                ${PRIMARY_EMAIL}
               WHERE ${ADDRESSABLE}
               ORDER BY c.name ASC, c.id ASC
            `;
    const result = await tx.execute<RecipientRow>(query);
    return result.rows.map(toRecipient);
  });
}

/** Recipients for a session audience. */
export function listSessionMessageRecipients(
  tenant: string,
  sessionId: string,
  audience: SessionMessageAudience,
  today: string,
): Promise<SessionMessageRecipient[]> {
  const subdomain = tenant.trim().toLowerCase();
  return queryRecipients(subdomain, sessionId, audience, today);
}
