import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  index,
  integer,
  primaryKey,
  foreignKey,
  varchar,
  boolean,
  check,
} from "drizzle-orm/pg-core";
import { workspaces } from "./platform.js";
import { faculty } from "./faculty.js";
import { sessionClasses } from "./sessionCoreTables.js";

/**
 * Session Class Faculty Roles (Model 6, class-level staff roles).
 *
 * Roles are first-class so a class can add a role before choosing any faculty. System presets
 * (`teacher`, `assistant_teacher`, `volunteer`) are localized for display; custom roles carry a
 * user-visible name. A class may hold several roles and an empty role.
 */
export const sessionClassFacultyRoles = pgTable(
  "session_class_faculty_roles",
  {
    id: text("id").notNull(),
    workspaceSubdomain: text("workspace_subdomain")
      .notNull()
      .references(() => workspaces.subdomain, { onDelete: "cascade" }),
    sessionClassId: text("session_class_id").notNull(),
    systemKey: varchar("system_key", { length: 40 }),
    name: varchar("name", { length: 100 }),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceSubdomain, table.sessionClassId, table.id] }),
    index("session_class_faculty_roles_workspace_class_idx").on(
      table.workspaceSubdomain,
      table.sessionClassId,
    ),
    foreignKey({
      name: "session_class_faculty_roles_class_fk",
      columns: [table.workspaceSubdomain, table.sessionClassId],
      foreignColumns: [sessionClasses.workspaceSubdomain, sessionClasses.id],
    }).onDelete("cascade"),
    check(
      "session_class_faculty_roles_key_check",
      sql`(${table.systemKey} IS NULL OR ${table.systemKey} IN ('teacher', 'assistant_teacher', 'volunteer'))`,
    ),
    check(
      "session_class_faculty_roles_name_check",
      sql`((${table.systemKey} IS NOT NULL AND ${table.name} IS NULL) OR (${table.systemKey} IS NULL AND ${table.name} IS NOT NULL))`,
    ),
    uniqueIndex("session_class_faculty_roles_class_system_key_uidx")
      .on(table.workspaceSubdomain, table.sessionClassId, table.systemKey)
      .where(sql`${table.systemKey} IS NOT NULL`),
    uniqueIndex("session_class_faculty_roles_class_name_uidx")
      .on(table.workspaceSubdomain, table.sessionClassId, sql`lower(btrim(${table.name}))`)
      .where(sql`${table.name} IS NOT NULL`),
  ],
);

/**
 * Session Class Faculty Members (Model 6, class-level staff assignments).
 *
 * A faculty member holds one role per class. One optional primary member is the class-card lead
 * and the legacy `session_classes.faculty_id` mirror.
 */
export const sessionClassFaculty = pgTable(
  "session_class_faculty",
  {
    id: text("id").notNull(),
    workspaceSubdomain: text("workspace_subdomain")
      .notNull()
      .references(() => workspaces.subdomain, { onDelete: "cascade" }),
    sessionClassId: text("session_class_id").notNull(),
    roleId: text("role_id").notNull(),
    facultyId: text("faculty_id").notNull(),
    facultyName: varchar("faculty_name", { length: 255 }).notNull().default(""),
    isPrimary: boolean("is_primary").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceSubdomain, table.sessionClassId, table.id] }),
    index("session_class_faculty_workspace_class_idx").on(
      table.workspaceSubdomain,
      table.sessionClassId,
    ),
    index("session_class_faculty_workspace_role_idx").on(table.workspaceSubdomain, table.roleId),
    index("session_class_faculty_workspace_faculty_idx").on(
      table.workspaceSubdomain,
      table.facultyId,
    ),
    foreignKey({
      name: "session_class_faculty_class_fk",
      columns: [table.workspaceSubdomain, table.sessionClassId],
      foreignColumns: [sessionClasses.workspaceSubdomain, sessionClasses.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "session_class_faculty_role_fk",
      columns: [table.workspaceSubdomain, table.sessionClassId, table.roleId],
      foreignColumns: [
        sessionClassFacultyRoles.workspaceSubdomain,
        sessionClassFacultyRoles.sessionClassId,
        sessionClassFacultyRoles.id,
      ],
    }).onDelete("cascade"),
    foreignKey({
      name: "session_class_faculty_faculty_fk",
      columns: [table.workspaceSubdomain, table.facultyId],
      foreignColumns: [faculty.workspaceSubdomain, faculty.id],
    }).onDelete("restrict"),
    uniqueIndex("session_class_faculty_class_faculty_uidx").on(
      table.workspaceSubdomain,
      table.sessionClassId,
      table.facultyId,
    ),
    uniqueIndex("session_class_faculty_one_primary_uidx")
      .on(table.workspaceSubdomain, table.sessionClassId)
      .where(sql`${table.isPrimary} = true`),
  ],
);
