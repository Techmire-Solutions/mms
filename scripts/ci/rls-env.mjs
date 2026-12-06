#!/usr/bin/env node
/**
 * Resolve the PostgreSQL connection URL for `test:rls`.
 *
 * Local dev defaults (`apps/api/.env`) typically connect as `postgres` (superuser),
 * which skips every RLS policy. CI's `test-backend-rls` provisions `mms_app` and
 * overrides `DATABASE_URL` with `MMS_DB_ROLE_ENFORCEMENT=strict`. This helper builds
 * the matching non-bypass URL from the active config without touching `.env`.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { ROOT } from "../lib/repo-paths.mjs";

export const DEFAULT_LOCAL_DATABASE_URL = "postgres://postgres:postgres@localhost:5432/mms";
export const DEFAULT_RLS_ROLE = "mms_app";
export const DEFAULT_RLS_PASSWORD = "mms_app_test";

/**
 * Extract `DATABASE_URL` from a `.env` file body, stripping surrounding quotes.
 * @param {string} content
 * @returns {string | null}
 */
export function parseDotEnvDatabaseUrl(content) {
  for (const rawLine of String(content ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^DATABASE_URL\s*=\s*(.+)$/);
    if (!match) continue;
    let value = match[1].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value.trim() || null;
  }
  return null;
}

/**
 * Derive a connection string for `role` with `password` on the same host/port/db.
 * @param {string} baseUrl
 * @param {{ role?: string, password?: string }} [options]
 * @returns {string}
 */
export function buildRlsDatabaseUrl(baseUrl, options = {}) {
  const role = options.role ?? DEFAULT_RLS_ROLE;
  const password = options.password ?? DEFAULT_RLS_PASSWORD;
  if (!password) {
    throw new Error("RLS role password must be non-empty.");
  }
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error(`Invalid DATABASE_URL: ${JSON.stringify(baseUrl)}`);
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(`DATABASE_URL must use postgres:// or postgresql:// (got ${parsed.protocol})`);
  }
  parsed.username = role;
  parsed.password = password;
  return parsed.toString();
}

/**
 * @param {{
 *   env?: NodeJS.ProcessEnv | Record<string, string | undefined>,
 *   envFileContent?: string,
 *   role?: string,
 *   password?: string,
 *   defaultUrl?: string,
 * }} [options]
 */
export function resolveRlsConnectionPlan(options = {}) {
  const env = options.env ?? process.env;
  const role = options.role ?? DEFAULT_RLS_ROLE;
  const password = options.password ?? env.MMS_DB_PASSWORD ?? DEFAULT_RLS_PASSWORD;
  const explicitUrl = env.RLS_DATABASE_URL?.trim();
  if (explicitUrl) {
    return {
      explicitRlsUrl: true,
      baseUrl: explicitUrl,
      candidateRlsUrl: explicitUrl,
    };
  }
  const baseUrl =
    env.DATABASE_URL?.trim() ||
    parseDotEnvDatabaseUrl(options.envFileContent ?? "") ||
    options.defaultUrl ||
    DEFAULT_LOCAL_DATABASE_URL;

  return {
    explicitRlsUrl: false,
    baseUrl,
    candidateRlsUrl: buildRlsDatabaseUrl(baseUrl, { role, password }),
  };
}

function main() {
  const envFilePath = path.join(ROOT, "apps/api/.env");
  const envFileContent = fs.existsSync(envFilePath) ? fs.readFileSync(envFilePath, "utf8") : "";
  const plan = resolveRlsConnectionPlan({ env: process.env, envFileContent });
  process.stdout.write(
    `${plan.baseUrl}\n${plan.candidateRlsUrl}\n${plan.explicitRlsUrl ? "1" : "0"}\n`,
  );
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main();
}
