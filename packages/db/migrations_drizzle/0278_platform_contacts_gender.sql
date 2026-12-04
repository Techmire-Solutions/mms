SET LOCAL lock_timeout = '2s';
--> statement-breakpoint
ALTER TABLE "platform_contacts" ADD COLUMN IF NOT EXISTS "gender" varchar(20);
