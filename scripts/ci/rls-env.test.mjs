import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  buildRlsDatabaseUrl,
  parseDotEnvDatabaseUrl,
  resolveRlsConnectionPlan,
} from "./rls-env.mjs";

const ROOT = process.cwd();

test("parseDotEnvDatabaseUrl extracts unquoted and quoted DATABASE_URL", () => {
  assert.equal(
    parseDotEnvDatabaseUrl(
      "# comment\nPORT=3000\nDATABASE_URL=postgres://postgres:pw@localhost:5432/mms\n",
    ),
    "postgres://postgres:pw@localhost:5432/mms",
  );
  assert.equal(
    parseDotEnvDatabaseUrl("  DATABASE_URL='postgresql://mms_app:secret@127.0.0.1:5432/mms'  "),
    "postgresql://mms_app:secret@127.0.0.1:5432/mms",
  );
  assert.equal(
    parseDotEnvDatabaseUrl('DATABASE_URL="postgres://u:p@db:5432/mms"'),
    "postgres://u:p@db:5432/mms",
  );
  assert.equal(parseDotEnvDatabaseUrl("PORT=3000\n# DATABASE_URL=ignored"), null);
});

test("buildRlsDatabaseUrl replaces credentials while preserving host, port, db and query", () => {
  assert.equal(
    buildRlsDatabaseUrl("postgres://postgres:localpw@localhost:5433/mms?sslmode=disable", {
      role: "mms_app",
      password: "mms_app_test",
    }),
    "postgres://mms_app:mms_app_test@localhost:5433/mms?sslmode=disable",
  );
  assert.throws(
    () => buildRlsDatabaseUrl("http://localhost:5432/mms", { password: "x" }),
    /postgres/i,
  );
  assert.throws(
    () => buildRlsDatabaseUrl("postgres://postgres@localhost:5432/mms", { password: "" }),
    /password/i,
  );
});

test("resolveRlsConnectionPlan respects explicit RLS_DATABASE_URL, then env DATABASE_URL, then env file, then default", () => {
  const explicit = resolveRlsConnectionPlan({
    env: {
      RLS_DATABASE_URL: "postgres://custom_rls:pw@db:5432/mms",
      DATABASE_URL: "postgres://postgres:pw@db:5432/mms",
    },
    envFileContent: "DATABASE_URL=postgres://ignored@db:5432/mms",
  });
  assert.equal(explicit.explicitRlsUrl, true);
  assert.equal(explicit.baseUrl, "postgres://custom_rls:pw@db:5432/mms");
  assert.equal(explicit.candidateRlsUrl, "postgres://custom_rls:pw@db:5432/mms");

  const fromEnvFile = resolveRlsConnectionPlan({
    env: {},
    envFileContent: "DATABASE_URL=postgres://postgres:secret@localhost:5432/mms",
    password: "pw",
  });
  assert.equal(fromEnvFile.explicitRlsUrl, false);
  assert.equal(fromEnvFile.baseUrl, "postgres://postgres:secret@localhost:5432/mms");
  assert.equal(fromEnvFile.candidateRlsUrl, "postgres://mms_app:pw@localhost:5432/mms");

  const fallback = resolveRlsConnectionPlan({ env: {}, envFileContent: "", password: "pw" });
  assert.equal(fallback.baseUrl, "postgres://postgres:postgres@localhost:5432/mms");
  assert.equal(fallback.candidateRlsUrl, "postgres://mms_app:pw@localhost:5432/mms");
});

test("local-ci.sh configures strict non-bypass RLS role enforcement for test:rls", () => {
  const localCi = fs.readFileSync(path.join(ROOT, "scripts/ci/local-ci.sh"), "utf8");
  assert.match(localCi, /scripts\/ci\/rls-env\.mjs/);
  assert.match(localCi, /MMS_DB_ROLE_ENFORCEMENT=strict/);
  assert.match(localCi, /provisionRlsRole\.ts/);
});
