SET LOCAL lock_timeout = '2s';
--> statement-breakpoint
CREATE TABLE "session_class_faculty" (
	"id" text NOT NULL,
	"workspace_subdomain" text NOT NULL,
	"session_class_id" text NOT NULL,
	"role_id" text NOT NULL,
	"faculty_id" text NOT NULL,
	"faculty_name" varchar(255) DEFAULT '' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_class_faculty_workspace_subdomain_session_class_id_id_pk" PRIMARY KEY("workspace_subdomain","session_class_id","id")
);
--> statement-breakpoint
CREATE TABLE "session_class_faculty_roles" (
	"id" text NOT NULL,
	"workspace_subdomain" text NOT NULL,
	"session_class_id" text NOT NULL,
	"system_key" varchar(40),
	"name" varchar(100),
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_class_faculty_roles_workspace_subdomain_session_class_id_id_pk" PRIMARY KEY("workspace_subdomain","session_class_id","id"),
	CONSTRAINT "session_class_faculty_roles_key_check" CHECK (("session_class_faculty_roles"."system_key" IS NULL OR "session_class_faculty_roles"."system_key" IN ('teacher', 'assistant_teacher', 'volunteer'))),
	CONSTRAINT "session_class_faculty_roles_name_check" CHECK ((("session_class_faculty_roles"."system_key" IS NOT NULL AND "session_class_faculty_roles"."name" IS NULL) OR ("session_class_faculty_roles"."system_key" IS NULL AND "session_class_faculty_roles"."name" IS NOT NULL)))
);
--> statement-breakpoint
ALTER TABLE "session_class_faculty" ADD CONSTRAINT "session_class_faculty_workspace_subdomain_workspaces_subdomain_fk" FOREIGN KEY ("workspace_subdomain") REFERENCES "public"."workspaces"("subdomain") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_class_faculty" ADD CONSTRAINT "session_class_faculty_class_fk" FOREIGN KEY ("workspace_subdomain","session_class_id") REFERENCES "public"."session_classes"("workspace_subdomain","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_class_faculty" ADD CONSTRAINT "session_class_faculty_role_fk" FOREIGN KEY ("workspace_subdomain","session_class_id","role_id") REFERENCES "public"."session_class_faculty_roles"("workspace_subdomain","session_class_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_class_faculty" ADD CONSTRAINT "session_class_faculty_faculty_fk" FOREIGN KEY ("workspace_subdomain","faculty_id") REFERENCES "public"."faculty"("workspace_subdomain","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_class_faculty_roles" ADD CONSTRAINT "session_class_faculty_roles_workspace_subdomain_workspaces_subdomain_fk" FOREIGN KEY ("workspace_subdomain") REFERENCES "public"."workspaces"("subdomain") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_class_faculty_roles" ADD CONSTRAINT "session_class_faculty_roles_class_fk" FOREIGN KEY ("workspace_subdomain","session_class_id") REFERENCES "public"."session_classes"("workspace_subdomain","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_class_faculty_workspace_class_idx" ON "session_class_faculty" USING btree ("workspace_subdomain","session_class_id");--> statement-breakpoint
CREATE INDEX "session_class_faculty_workspace_role_idx" ON "session_class_faculty" USING btree ("workspace_subdomain","role_id");--> statement-breakpoint
CREATE INDEX "session_class_faculty_workspace_faculty_idx" ON "session_class_faculty" USING btree ("workspace_subdomain","faculty_id");--> statement-breakpoint
CREATE UNIQUE INDEX "session_class_faculty_class_faculty_uidx" ON "session_class_faculty" USING btree ("workspace_subdomain","session_class_id","faculty_id");--> statement-breakpoint
CREATE UNIQUE INDEX "session_class_faculty_one_primary_uidx" ON "session_class_faculty" USING btree ("workspace_subdomain","session_class_id") WHERE "session_class_faculty"."is_primary" = true;--> statement-breakpoint
CREATE INDEX "session_class_faculty_roles_workspace_class_idx" ON "session_class_faculty_roles" USING btree ("workspace_subdomain","session_class_id");--> statement-breakpoint
CREATE UNIQUE INDEX "session_class_faculty_roles_class_system_key_uidx" ON "session_class_faculty_roles" USING btree ("workspace_subdomain","session_class_id","system_key") WHERE "session_class_faculty_roles"."system_key" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "session_class_faculty_roles_class_name_uidx" ON "session_class_faculty_roles" USING btree ("workspace_subdomain","session_class_id",lower(btrim("name"))) WHERE "session_class_faculty_roles"."name" IS NOT NULL;--> statement-breakpoint

-- Class faculty tables are tenant children just like the other session_class_* tables.
ALTER TABLE "session_class_faculty_roles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "session_class_faculty_roles" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "session_class_faculty_roles";--> statement-breakpoint
CREATE POLICY "tenant_isolation_policy" ON "session_class_faculty_roles"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR workspace_subdomain = current_setting('app.current_tenant', true)
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR workspace_subdomain = current_setting('app.current_tenant', true)
  );--> statement-breakpoint

ALTER TABLE "session_class_faculty" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "session_class_faculty" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "session_class_faculty";--> statement-breakpoint
CREATE POLICY "tenant_isolation_policy" ON "session_class_faculty"
  FOR ALL
  USING (
    current_setting('app.rls_bypass', true) = 'on'
    OR workspace_subdomain = current_setting('app.current_tenant', true)
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'on'
    OR workspace_subdomain = current_setting('app.current_tenant', true)
  );--> statement-breakpoint

-- Existing lead instructors become the Teacher preset's primary member. Deterministic ids make
-- the backfill idempotent if it is replayed before the table is used.
INSERT INTO "session_class_faculty_roles" (
  "id", "workspace_subdomain", "session_class_id", "system_key", "name", "sort_order"
)
SELECT
  'legacy-class-teacher-' || c."id",
  c."workspace_subdomain",
  c."id",
  'teacher',
  NULL,
  0
FROM "session_classes" c
WHERE c."faculty_id" IS NOT NULL
  AND btrim(c."faculty_id") <> ''
ON CONFLICT DO NOTHING;--> statement-breakpoint

INSERT INTO "session_class_faculty" (
  "id", "workspace_subdomain", "session_class_id", "role_id", "faculty_id", "faculty_name", "is_primary"
)
SELECT
  'legacy-class-teacher-member-' || c."id",
  c."workspace_subdomain",
  c."id",
  r."id",
  c."faculty_id",
  COALESCE(c."faculty_name", ''),
  true
FROM "session_classes" c
JOIN "session_class_faculty_roles" r
  ON r."workspace_subdomain" = c."workspace_subdomain"
 AND r."session_class_id" = c."id"
 AND r."system_key" = 'teacher'
WHERE c."faculty_id" IS NOT NULL
  AND btrim(c."faculty_id") <> ''
ON CONFLICT DO NOTHING;
