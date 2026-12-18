SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE "obligation_contact_commissions" (
	"id" text NOT NULL,
	"workspace_subdomain" text NOT NULL,
	"contact_id" varchar(64) NOT NULL,
	"percentage" numeric(5, 2) NOT NULL,
	"account_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "obligation_contact_commissions_workspace_subdomain_id_pk" PRIMARY KEY("workspace_subdomain","id"),
	CONSTRAINT "obligation_contact_commissions_percentage_chk" CHECK ("obligation_contact_commissions"."percentage" > 0 AND "obligation_contact_commissions"."percentage" <= 100)
);
--> statement-breakpoint
ALTER TABLE "obligation_contact_commissions" ADD CONSTRAINT "obligation_contact_commissions_workspace_subdomain_workspaces_subdomain_fk" FOREIGN KEY ("workspace_subdomain") REFERENCES "public"."workspaces"("subdomain") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "obligation_contact_commissions" ADD CONSTRAINT "obligation_contact_commissions_contact_fk" FOREIGN KEY ("workspace_subdomain","contact_id") REFERENCES "public"."contacts"("workspace_subdomain","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "obligation_contact_commissions" ADD CONSTRAINT "obligation_contact_commissions_account_fk" FOREIGN KEY ("workspace_subdomain","account_id") REFERENCES "public"."accounting_accounts"("workspace_subdomain","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
-- The table is created empty in this migration, so plain (non-concurrent) index builds are safe.
CREATE UNIQUE INDEX "obligation_contact_commissions_workspace_contact_uidx" ON "obligation_contact_commissions" USING btree ("workspace_subdomain","contact_id");--> statement-breakpoint
CREATE INDEX "obligation_contact_commissions_workspace_account_idx" ON "obligation_contact_commissions" USING btree ("workspace_subdomain","account_id");--> statement-breakpoint

ALTER TABLE "obligation_contact_commissions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "obligation_contact_commissions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "obligation_contact_commissions";--> statement-breakpoint
CREATE POLICY "tenant_isolation_policy" ON "obligation_contact_commissions"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR workspace_subdomain = current_setting('app.current_tenant', true)
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR workspace_subdomain = current_setting('app.current_tenant', true)
  );--> statement-breakpoint

-- Receipt-level commission snapshot. A constant default is metadata-only (no table rewrite), and
-- every existing receipt is "commission not applied" with no snapshot, which the check accepts.
ALTER TABLE "obligation_collections" ADD COLUMN IF NOT EXISTS "commission_applied" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "obligation_collections" ADD COLUMN IF NOT EXISTS "commission_percentage" numeric(5, 2);--> statement-breakpoint
ALTER TABLE "obligation_collections" ADD COLUMN IF NOT EXISTS "commission_account_id" text;--> statement-breakpoint
ALTER TABLE "obligation_collections"
  ADD CONSTRAINT "obligation_collections_commission_account_fk"
  FOREIGN KEY ("workspace_subdomain","commission_account_id")
  REFERENCES "public"."accounting_accounts"("workspace_subdomain","id") ON DELETE RESTRICT NOT VALID;--> statement-breakpoint
ALTER TABLE "obligation_collections" VALIDATE CONSTRAINT "obligation_collections_commission_account_fk";--> statement-breakpoint
ALTER TABLE "obligation_collections"
  ADD CONSTRAINT "obligation_collections_commission_chk" CHECK (("obligation_collections"."commission_applied" AND "obligation_collections"."commission_percentage" > 0 AND "obligation_collections"."commission_percentage" <= 100 AND "obligation_collections"."commission_account_id" IS NOT NULL) OR (NOT "obligation_collections"."commission_applied" AND "obligation_collections"."commission_percentage" IS NULL AND "obligation_collections"."commission_account_id" IS NULL)) NOT VALID;--> statement-breakpoint
ALTER TABLE "obligation_collections" VALIDATE CONSTRAINT "obligation_collections_commission_chk";
