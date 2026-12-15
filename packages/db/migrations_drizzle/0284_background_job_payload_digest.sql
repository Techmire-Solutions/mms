SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "background_jobs" ADD COLUMN IF NOT EXISTS "payload_digest" text;
