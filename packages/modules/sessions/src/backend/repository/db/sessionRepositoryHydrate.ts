import { sql } from "drizzle-orm";
import { type Session } from "@mms/contracts";
import {
  type sessionFaculty,
  type sessionClasses,
  type sessionClassFacultyRoles,
  type sessionClassFaculty,
} from "@mms/db/schema";
import { type TenantTransaction } from "@mms/db/context";
import { sessionRowToRecord } from "./sessionRepositoryMappers.js";
import {
  hydrateSessionsListAggregated,
  type SessionRow,
} from "./sessionRepositoryHydrateAggregated.js";
import { hydrateSessionsListBatched } from "./sessionRepositoryHydrateBatched.js";
import { enrollmentHoldsSeatSql } from "./enrollmentSeatSql.js";

export {
  listSessionsByWorkspace,
  findSessionById,
  findSessionsByIds,
  findSessionsSummaryByIds,
  findClassesByIds,
  findClassById,
} from "./sessionRepositoryQueries.js";

export { hydrateSessionsListAggregated, type SessionRow };

type Transaction = TenantTransaction;
type SessionFacultyRow = typeof sessionFaculty.$inferSelect;
type ClassRow = typeof sessionClasses.$inferSelect;
type FacultyRoleRow = Pick<
  typeof sessionClassFacultyRoles.$inferSelect,
  "id" | "sessionClassId" | "systemKey" | "name" | "sortOrder"
>;
type FacultyMemberRow = Pick<
  typeof sessionClassFaculty.$inferSelect,
  "id" | "roleId" | "facultyId" | "facultyName" | "isPrimary"
>;

const SESSION_HYDRATION_BATCH_SIZE = 250;

export async function hydrateSessionsList(
  tx: Transaction,
  subdomain: string,
  sessionRows: SessionRow[],
): Promise<Session[]> {
  if (sessionRows.length === 0) return [];
  if (sessionRows.length > SESSION_HYDRATION_BATCH_SIZE) {
    const results: Session[] = [];
    for (let i = 0; i < sessionRows.length; i += SESSION_HYDRATION_BATCH_SIZE) {
      const slice = sessionRows.slice(i, i + SESSION_HYDRATION_BATCH_SIZE);
      const batch = await hydrateSessionsList(tx, subdomain, slice);
      results.push(...batch);
    }
    return results;
  }

  // Attempt consolidated O(1) SQL aggregation when tx.execute is available
  if (
    process.env.MMS_DISABLE_AGGREGATED_CHILD_HYDRATION !== "true" &&
    typeof (tx as { execute?: unknown })?.execute === "function"
  ) {
    try {
      return await hydrateSessionsListAggregated(tx, subdomain, sessionRows);
    } catch {
      // Fallback to batched queries when execute fails (e.g., partial mock dialect)
    }
  }

  return hydrateSessionsListBatched(tx, subdomain, sessionRows);
}

/**
 * Lean hydration for the Work list: loads `classes` & `faculty` counts for the directory cards/table.
 */
export async function hydrateSessionsListSummary(
  tx: Transaction,
  subdomain: string,
  sessionRows: SessionRow[],
): Promise<Session[]> {
  if (sessionRows.length === 0) return [];
  if (sessionRows.length > SESSION_HYDRATION_BATCH_SIZE) {
    const results: Session[] = [];
    for (let i = 0; i < sessionRows.length; i += SESSION_HYDRATION_BATCH_SIZE) {
      const slice = sessionRows.slice(i, i + SESSION_HYDRATION_BATCH_SIZE);
      const batch = await hydrateSessionsListSummary(tx, subdomain, slice);
      results.push(...batch);
    }
    return results;
  }
  const sessionIds = sessionRows.map((s) => s.id);

  const queryResult = await (tx as { execute: (q: unknown) => Promise<unknown> }).execute(sql`
    SELECT
      s.id AS "sessionId",
      COALESCE((
        SELECT json_agg(json_build_object(
          'id', f.id,
          'sessionId', f.session_id,
          'workspaceSubdomain', f.workspace_subdomain,
          'facultyId', f.faculty_id,
          'facultyName', f.faculty_name,
          'role', f.role,
          'status', f.status,
          'createdAt', f.created_at
        ))
        FROM session_faculty f
        WHERE f.session_id = s.id AND f.workspace_subdomain = ${subdomain}
      ), '[]'::json) AS faculty,
      COALESCE((
        SELECT json_agg(json_build_object(
          'id', r.id,
          'sessionClassId', r.session_class_id,
          'systemKey', r.system_key,
          'name', r.name,
          'sortOrder', r.sort_order
        ) ORDER BY r.sort_order, r.created_at)
        FROM session_class_faculty_roles r
        JOIN session_classes frc
          ON frc.workspace_subdomain = r.workspace_subdomain
         AND frc.id = r.session_class_id
        WHERE frc.session_id = s.id AND frc.workspace_subdomain = ${subdomain}
      ), '[]'::json) AS "facultyRoleRows",
      COALESCE((
        SELECT json_agg(json_build_object(
          'id', m.id,
          'roleId', m.role_id,
          'facultyId', m.faculty_id,
          'facultyName', m.faculty_name,
          'isPrimary', m.is_primary
        ) ORDER BY m.created_at)
        FROM session_class_faculty m
        JOIN session_classes fmc
          ON fmc.workspace_subdomain = m.workspace_subdomain
         AND fmc.id = m.session_class_id
        WHERE fmc.session_id = s.id AND fmc.workspace_subdomain = ${subdomain}
      ), '[]'::json) AS "facultyMemberRows",
      COALESCE((
        SELECT json_agg(json_build_object(
          'id', c.id,
          'sessionId', c.session_id,
          'workspaceSubdomain', c.workspace_subdomain,
          'name', c.name,
          'ageMin', c.age_min,
          'ageMax', c.age_max,
          'gender', c.gender,
          'facultyId', c.faculty_id,
          'facultyName', c.faculty_name,
          'capacity', c.capacity,
          'enrolled', (SELECT count(*)::int FROM enrollments e WHERE e.workspace_subdomain = c.workspace_subdomain AND e.session_id = c.session_id AND e.class_id = c.id AND e.deleted_at IS NULL AND ${enrollmentHoldsSeatSql("e")}),
          'room', c.room,
          'programId', c.program_id,
          'sortOrder', c.sort_order,
          'createdAt', c.created_at
        ) ORDER BY c.sort_order)
        FROM session_classes c
        WHERE c.session_id = s.id AND c.workspace_subdomain = ${subdomain}
      ), '[]'::json) AS classes
    FROM (VALUES ${sql.join(
      sessionIds.map((id) => sql`(${id}::text)`),
      sql`, `,
    )}) AS s(id)
  `);

  const rows = (
    Array.isArray(queryResult) ? queryResult : ((queryResult as { rows?: unknown[] })?.rows ?? [])
  ) as Array<{
    sessionId: unknown;
    faculty?: SessionFacultyRow[];
    facultyRoleRows?: FacultyRoleRow[];
    facultyMemberRows?: FacultyMemberRow[];
    classes?: ClassRow[];
  }>;
  const facultyBySession = new Map<string, SessionFacultyRow[]>();
  const classesBySession = new Map<string, ClassRow[]>();
  const facultyRoleRows: FacultyRoleRow[] = [];
  const facultyMemberRows: FacultyMemberRow[] = [];
  for (const row of rows) {
    const sid = String(row.sessionId);
    if (Array.isArray(row.faculty)) facultyBySession.set(sid, row.faculty);
    if (Array.isArray(row.facultyRoleRows)) facultyRoleRows.push(...row.facultyRoleRows);
    if (Array.isArray(row.facultyMemberRows)) facultyMemberRows.push(...row.facultyMemberRows);
    if (Array.isArray(row.classes)) classesBySession.set(sid, row.classes);
  }

  return sessionRows.map((row: any) =>
    sessionRowToRecord(
      row,
      facultyBySession.get(row.id) ?? [],
      classesBySession.get(row.id) ?? [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      facultyRoleRows,
      facultyMemberRows,
    ),
  );
}
