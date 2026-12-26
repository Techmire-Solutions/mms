SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "father_name" varchar(150);
