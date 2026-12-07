-- Out-of-band trgm indexes for messaging log search.
--
-- `messagingLogsQueryRepository` searches with leading-wildcard ILIKE on body,
-- subject and contact_id, which no btree index can serve. Build these with
-- CONCURRENTLY on the hot message_logs table (never inside a migration
-- transaction); the deploy background step applies them idempotently.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "message_logs_body_trgm_idx"
  ON "message_logs" USING gin ("body" gin_trgm_ops);
--> statement-breakpoint

CREATE INDEX CONCURRENTLY IF NOT EXISTS "message_logs_subject_trgm_idx"
  ON "message_logs" USING gin ("subject" gin_trgm_ops);
--> statement-breakpoint

CREATE INDEX CONCURRENTLY IF NOT EXISTS "message_logs_contact_id_trgm_idx"
  ON "message_logs" USING gin ("contact_id" gin_trgm_ops);
