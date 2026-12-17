import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Ratchet for the production TLS renewal workflow.
 *
 * The 2026-12 outage happened because the workflow depended on missing Name.com
 * credentials, wrote acme.sh artifacts into certbot's lineage, and never proved
 * the served certificate covered the expected hostnames. These assertions keep
 * certbot as the single manager and keep the fail-closed checks in place.
 */
const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
const workflow = readFileSync(path.join(repoRoot, ".github/workflows/renew-tls-cert.yml"), "utf8");
const remote = readFileSync(path.join(repoRoot, "scripts/ci/remote/renew-tls.sh"), "utf8");
const validateSecrets = readFileSync(path.join(repoRoot, "scripts/ci/validate-secrets.sh"), "utf8");

test("TLS renewal shell scripts pass bash syntax check", () => {
  for (const rel of [
    "scripts/ci/remote/renew-tls.sh",
    "scripts/ci/validate-secrets.sh",
    "scripts/ci/ssh-exec.sh",
  ]) {
    execFileSync("bash", ["-n", path.join(repoRoot, rel)], { stdio: "pipe" });
  }
});

test("TLS renewal uses certbot as the only certificate manager", () => {
  assert.match(workflow, /scripts\/ci\/remote\/renew-tls\.sh/);
  assert.match(remote, /certbot/);
  assert.doesNotMatch(workflow, /acme\.sh|NAMECOM|Name\.com|get\.acme\.sh/i);
  assert.doesNotMatch(
    remote,
    /acme\.sh|NAMECOM|Name\.com|get\.acme\.sh|--dnssleep|--install-cronjob/i,
  );
  assert.doesNotMatch(remote, /grav\.aabtaab\.com|grave\.darulquran\.pk/);
});

test("TLS renewal always validates the pinned SSH known-hosts secret", () => {
  assert.match(workflow, /validate-secrets\.sh[^\n]*SSH_KNOWN_HOSTS/);
  assert.match(workflow, /\bSSH_KNOWN_HOSTS:\s*\$\{\{\s*secrets\.SSH_KNOWN_HOSTS\s*\}\}/);
});

test("TLS renewal runs on a schedule and fails when the served cert is near expiry", () => {
  assert.match(workflow, /^on:\s*$/m);
  assert.match(workflow, /schedule:\s*\n\s*- cron:/);
  assert.match(workflow, /openssl x509[^\n]*-checkend/);
  assert.match(remote, /openssl x509[^\n]*-checkend/);
});

test("TLS renewal verifies the registered tenant hostnames and the served SAN", () => {
  assert.match(remote, /\/api\/workspace\/registry/);
  assert.match(remote, /subjectAltName/);
  assert.match(remote, /-servername/);
  assert.match(remote, /FORCE_RENEW/);
  assert.doesNotMatch(workflow, /wildcard/i);
  assert.doesNotMatch(remote, /wildcard/i);
});

test("TLS renewal backs up certbot state and sets an EXIT rollback guard", () => {
  assert.match(remote, /trap\s+\w+\s+EXIT/);
  assert.match(remote, /BACKUP_DIR/);
  assert.match(remote, /cp -a/);
  assert.match(remote, /rollback/);
});

test("validate-secrets points operators at environment-scoped secrets", () => {
  assert.match(validateSecrets, /environment/i);
});
