SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tenant_notifications_workspace_audience_created_idx"
  ON "tenant_notifications" USING btree ("workspace_subdomain", "audience_permission", "created_at" DESC);
