SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "background_jobs" ADD COLUMN IF NOT EXISTS "cancel_requested_at" timestamp with time zone;
