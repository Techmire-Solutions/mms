-- MMS Audit Trail Partitioning, Immutability & Merkle Rollup
-- Deployed DDL excerpt: packages/db/migrations_drizzle/0102_modern_audit_trail.sql
-- and 0235_audit_trail_immutability.sql. Keep this file in sync with those migrations.

CREATE TABLE IF NOT EXISTS "audit_trail_events" (
  "id" bigint GENERATED ALWAYS AS IDENTITY,
  "workspace_subdomain" varchar(64) NOT NULL,
  "table_name" varchar(64) NOT NULL,
  "record_id" varchar(128) NOT NULL,
  "action_type" varchar(32) NOT NULL,
  "real_user_id" varchar(64) NOT NULL,
  "impersonated_user_id" varchar(64),
  "ip_address" varchar(45),
  "client_app" varchar(64),
  "session_id" varchar(128),
  "correlation_id" varchar(128) NOT NULL,
  "api_endpoint" varchar(255),
  "http_method" varchar(16),
  "old_state" text,
  "new_state" text,
  "hash_previous" varchar(64) NOT NULL,
  "hash_current" varchar(64) NOT NULL,
  "verification_status" varchar(32) NOT NULL DEFAULT 'VERIFIED',
  "transaction_timestamp" timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY ("workspace_subdomain", "transaction_timestamp", "id")
) PARTITION BY RANGE ("transaction_timestamp");

CREATE TABLE IF NOT EXISTS "audit_trail_events_y2026m09" PARTITION OF "audit_trail_events"
  FOR VALUES FROM ('2026-09-01 00:00:00+00') TO ('2026-10-01 00:00:00+00');

CREATE TABLE IF NOT EXISTS "audit_trail_events_default" PARTITION OF "audit_trail_events" DEFAULT;

CREATE INDEX IF NOT EXISTS "audit_trail_events_ws_ts_desc_idx" ON "audit_trail_events" ("workspace_subdomain", "transaction_timestamp" DESC);
CREATE INDEX IF NOT EXISTS "audit_trail_events_ws_corr_idx" ON "audit_trail_events" ("workspace_subdomain", "correlation_id");

-- Append-only guard with the documented purge escape hatch.
CREATE OR REPLACE FUNCTION "audit_trail_events_forbid_mutation"()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.allow_audit_purge', true) IN ('on', 'true', '1')
     OR current_setting('app.allow_hard_purge', true) IN ('on', 'true', '1') THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_trail_events is append-only (% is rejected)', TG_OP
    USING ERRCODE = 'check_violation';
END; $$;

DROP TRIGGER IF EXISTS "trg_audit_trail_immutable" ON "audit_trail_events";
CREATE TRIGGER "trg_audit_trail_immutable"
  BEFORE UPDATE OR DELETE ON "audit_trail_events"
  FOR EACH ROW EXECUTE FUNCTION "audit_trail_events_forbid_mutation"();

-- Merkle root rollups for certificate-transparency scaling.
CREATE TABLE IF NOT EXISTS "audit_merkle_roots" (
  "id" varchar(64) PRIMARY KEY,
  "root_hash" varchar(64) NOT NULL,
  "period_start" timestamptz NOT NULL,
  "period_end" timestamptz NOT NULL,
  "shard_count" integer NOT NULL,
  "published_at" timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS "audit_merkle_roots_published_desc_idx" ON "audit_merkle_roots" ("published_at" DESC);
