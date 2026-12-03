SET LOCAL lock_timeout = '2s';
--> statement-breakpoint
ALTER TABLE "platform_users" ADD COLUMN IF NOT EXISTS "must_change_password" boolean DEFAULT false NOT NULL;
