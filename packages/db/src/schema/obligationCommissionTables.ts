/**
 * Contact-wise commission rates for obligation receipts (Obligations → Setup → Commission).
 *
 * One row per reference contact: the commission % taken off a receipt when the user applies it,
 * and the ledger account the commission is credited to. Receipts snapshot both values
 * (`obligation_collections.commission_*`), so editing or removing a rate never re-splits a
 * receipt that already posted.
 */
import {
  pgTable,
  text,
  timestamp,
  index,
  uniqueIndex,
  primaryKey,
  varchar,
  numeric,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { workspaces } from "./platform.js";
import { accountingAccounts } from "./accountingAccounts.js";
import { contacts } from "./contactCoreTables.js";

export const obligationContactCommissions = pgTable(
  "obligation_contact_commissions",
  {
    id: text("id").notNull(),
    workspaceSubdomain: text("workspace_subdomain")
      .notNull()
      .references(() => workspaces.subdomain, { onDelete: "cascade" }),
    contactId: varchar("contact_id", { length: 64 }).notNull(),
    percentage: numeric("percentage", { precision: 5, scale: 2 }).notNull(),
    accountId: text("account_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceSubdomain, table.id] }),
    // Configuration, not a financial record: a purged contact takes its rate with it. Receipts
    // keep their own snapshot of the rate and account.
    foreignKey({
      columns: [table.workspaceSubdomain, table.contactId],
      foreignColumns: [contacts.workspaceSubdomain, contacts.id],
      name: "obligation_contact_commissions_contact_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.workspaceSubdomain, table.accountId],
      foreignColumns: [accountingAccounts.workspaceSubdomain, accountingAccounts.id],
      name: "obligation_contact_commissions_account_fk",
    }).onDelete("restrict"),
    // One rate per contact; the entry form looks a contact up by this key.
    uniqueIndex("obligation_contact_commissions_workspace_contact_uidx").on(
      table.workspaceSubdomain,
      table.contactId,
    ),
    // Supports the RESTRICT probe when a ledger account is deleted.
    index("obligation_contact_commissions_workspace_account_idx").on(
      table.workspaceSubdomain,
      table.accountId,
    ),
    check(
      "obligation_contact_commissions_percentage_chk",
      sql`${table.percentage} > 0 AND ${table.percentage} <= 100`,
    ),
  ],
);

export type ObligationContactCommissionRow = typeof obligationContactCommissions.$inferSelect;
export type InsertObligationContactCommissionRow = typeof obligationContactCommissions.$inferInsert;
