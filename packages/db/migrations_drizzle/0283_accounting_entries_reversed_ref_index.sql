SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "accounting_entries_workspace_reversed_ref_idx"
  ON "accounting_entries" USING btree ("workspace_subdomain", "reversed_ref")
  WHERE "deleted_at" IS NULL AND "reversed_ref" IS NOT NULL;
