SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "obligation_collections"
  ADD COLUMN IF NOT EXISTS "debit_account_id" text;
--> statement-breakpoint
ALTER TABLE "obligation_collections"
  ADD CONSTRAINT "obligation_collections_debit_account_fk"
  FOREIGN KEY ("workspace_subdomain", "debit_account_id")
  REFERENCES "accounting_accounts"("workspace_subdomain", "id") ON DELETE RESTRICT NOT VALID;
--> statement-breakpoint
ALTER TABLE "obligation_collections" VALIDATE CONSTRAINT "obligation_collections_debit_account_fk";
