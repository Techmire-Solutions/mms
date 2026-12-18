import {
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  index,
  integer,
  boolean,
  jsonb,
  primaryKey,
  varchar,
  foreignKey,
} from "drizzle-orm/pg-core";
import { desc, sql } from "drizzle-orm";
import type { DocumentTemplate, PersistedSavedReportCategory } from "@mms/contracts";
import { workspaces } from "./platform.js";
import { tenantUsers } from "./contacts.js";

export const collections = pgTable("collections", {
  name: text("name").primaryKey(),
  data: jsonb("data").$type<unknown[]>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

export const objects = pgTable("objects", {
  key: text("key").primaryKey(),
  data: jsonb("data").$type<unknown>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

/** Ephemeral auth state: handoffs, 2FA challenges, refresh tokens. */
export const authArtifacts = pgTable(
  "auth_artifacts",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    /** Indexed opaque key (e.g. refresh token hash) for O(1) lookup. */
    lookupKey: text("lookup_key"),
    /** Indexed scope (e.g. user:{id} or ws:{subdomain}) for bulk revoke. */
    scopeKey: text("scope_key"),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("auth_artifacts_kind_expires_idx").on(table.kind, table.expiresAt),
    uniqueIndex("auth_artifacts_lookup_key_uidx")
      .on(table.lookupKey)
      .where(sql`${table.lookupKey} is not null`),
    index("auth_artifacts_scope_key_idx")
      .on(table.scopeKey)
      .where(sql`${table.scopeKey} is not null`),
  ],
);

export const backgroundJobs = pgTable(
  "background_jobs",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    userId: text("user_id").notNull(),
    moduleId: text("module_id").notNull(),
    kind: text("kind").notNull(),
    status: text("status").notNull().default("pending"),
    label: text("label").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    /**
     * SHA-256 fingerprint of the idempotent request fields (canonical JSON). Survives terminal
     * payload clearing so a completed/failed job can still reject a mismatched retry.
     */
    payloadDigest: text("payload_digest"),
    progressCurrent: integer("progress_current"),
    progressTotal: integer("progress_total"),
    artifactId: text("artifact_id"),
    hasDownload: boolean("has_download").notNull().default(false),
    error: text("error"),
    /** Row-level errors for CSV/bulk imports (bounded, sanitized by the runner). */
    errors: jsonb("errors").$type<Array<{ row: number; reason: string }>>(),
    /** Import outcome: rows saved as new records vs rows that updated an existing record. */
    addedCount: integer("added_count"),
    updatedCount: integer("updated_count"),
    /** Set when a job exhausted its BullMQ retries and entered the dead-letter state. */
    deadLetteredAt: timestamp("dead_lettered_at", { withTimezone: true, mode: "date" }),
    completedAt: timestamp("completed_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    /** Set when the owner requests cancellation; the worker acknowledges it by moving to `cancelled`. */
    cancelRequestedAt: timestamp("cancel_requested_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.userId],
      foreignColumns: [tenantUsers.workspaceSubdomain, tenantUsers.id],
    }).onDelete("cascade"),
    index("background_jobs_tenant_user_idx").on(table.tenantId, table.userId),
    index("background_jobs_tenant_user_created_idx").on(
      table.tenantId,
      table.userId,
      desc(table.createdAt),
    ),
    index("background_jobs_status_idx").on(table.status),
    index("background_jobs_dead_letter_idx")
      .on(table.deadLetteredAt)
      .where(sql`${table.deadLetteredAt} is not null`),
  ],
);

/** Report presets — generic modules + Contacts (`category = 'contacts'`). */
export const savedReports = pgTable(
  "saved_reports",
  {
    id: text("id").notNull(),
    workspaceSubdomain: text("workspace_subdomain")
      .notNull()
      .references(() => workspaces.subdomain, { onDelete: "cascade" }),
    category: text("category").$type<PersistedSavedReportCategory>().notNull(),
    name: text("name").notNull(),
    filters: jsonb("filters").$type<Record<string, unknown>>().notNull(),
    lastRunAt: timestamp("last_run_at", { withTimezone: true, mode: "date" }).notNull(),
    createdBy: text("created_by").notNull(),
    createdByName: text("created_by_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceSubdomain, table.id] }),
    index("saved_reports_workspace_category_creator_idx").on(
      table.workspaceSubdomain,
      table.category,
      table.createdBy,
    ),
    index("saved_reports_workspace_category_created_idx").on(
      table.workspaceSubdomain,
      table.category,
      desc(table.createdAt),
    ),
  ],
);

export const userActivityLogs = pgTable(
  "user_activity_logs",
  {
    id: text("id").notNull(),
    workspaceSubdomain: text("workspace_subdomain")
      .notNull()
      .references(() => workspaces.subdomain, { onDelete: "cascade" }),
    userId: varchar("user_id", { length: 64 }).notNull(),
    action: varchar("action", { length: 50 }).notNull(),
    module: varchar("module", { length: 100 }).notNull(),
    detail: text("detail").notNull().default(""),
    ts: varchar("ts", { length: 35 }).notNull(),
    ip: varchar("ip", { length: 50 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceSubdomain, table.id] }),
    index("user_activity_logs_workspace_user_idx").on(table.workspaceSubdomain, table.userId),
    index("user_activity_logs_workspace_action_idx").on(table.workspaceSubdomain, table.action),
    index("user_activity_logs_workspace_module_idx").on(table.workspaceSubdomain, table.module),
    index("user_activity_logs_workspace_ts_idx").on(table.workspaceSubdomain, table.ts),
    index("user_activity_logs_workspace_ts_desc_idx").on(table.workspaceSubdomain, desc(table.ts)),
  ],
);

export const userUiPreferences = pgTable(
  "user_ui_preferences",
  {
    workspaceSubdomain: text("workspace_subdomain")
      .notNull()
      .references(() => workspaces.subdomain, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    state: jsonb("state").$type<Record<string, unknown>>().notNull().default({}),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceSubdomain, table.userId] }),
    foreignKey({
      columns: [table.workspaceSubdomain, table.userId],
      foreignColumns: [tenantUsers.workspaceSubdomain, tenantUsers.id],
    }).onDelete("cascade"),
  ],
);

export const dataMigrations = pgTable("data_migrations", {
  id: text("id").primaryKey(),
  appliedAt: timestamp("applied_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

export const documentTemplates = pgTable(
  "document_templates",
  {
    workspaceSubdomain: text("workspace_subdomain")
      .notNull()
      .references(() => workspaces.subdomain, { onDelete: "cascade" }),
    key: varchar("key", { length: 128 }).notNull(),
    template: jsonb("template").$type<DocumentTemplate>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceSubdomain, table.key] }),
    index("document_templates_workspace_key_idx").on(table.workspaceSubdomain, table.key),
  ],
);

/* ========================================================================= */
/*                         ROW INFER TYPES                                   */
/* ========================================================================= */

export type CollectionRow = typeof collections.$inferSelect;
export type InsertCollectionRow = typeof collections.$inferInsert;
export type ObjectRow = typeof objects.$inferSelect;
export type InsertObjectRow = typeof objects.$inferInsert;
export type AuthArtifactRow = typeof authArtifacts.$inferSelect;
export type InsertAuthArtifactRow = typeof authArtifacts.$inferInsert;
export type BackgroundJobRow = typeof backgroundJobs.$inferSelect;
export type InsertBackgroundJobRow = typeof backgroundJobs.$inferInsert;
export type SavedReportRow = typeof savedReports.$inferSelect;
export type InsertSavedReportRow = typeof savedReports.$inferInsert;
export type UserActivityLogRow = typeof userActivityLogs.$inferSelect;
export type InsertUserActivityLogRow = typeof userActivityLogs.$inferInsert;
export type DataMigrationRow = typeof dataMigrations.$inferSelect;
export type InsertDataMigrationRow = typeof dataMigrations.$inferInsert;
export type UserUiPreferencesRow = typeof userUiPreferences.$inferSelect;
export type InsertUserUiPreferencesRow = typeof userUiPreferences.$inferInsert;
export type DocumentTemplateRow = typeof documentTemplates.$inferSelect;
export type InsertDocumentTemplateRow = typeof documentTemplates.$inferInsert;
