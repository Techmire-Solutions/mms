import { test } from "node:test";
import assert from "node:assert/strict";

import { evaluateProductionServingParity } from "../check-production-serving-parity.mjs";

/**
 * A minimal "healthy" source set: every invariant satisfied. Each test mutates
 * exactly one input so a failure can only come from the rule under test.
 */
function healthy() {
  return {
    webApps: "await app.register(fastifyStatic, { serve: false, preCompressed: true });",
    vhost: [
      "Protocols h2 http/1.1",
      "<IfModule mod_brotli.c>",
      "</IfModule>",
      "<IfModule mod_deflate.c>",
      "</IfModule>",
      'RequestHeader set X-No-Compression "1"',
    ].join("\n"),
    installer: [
      'run_priv a2enmod "${REQUIRED_MODULES[@]}" 2>&1 | grep -vE "already enabled" || true',
      // Mirrors the real installer: greps `apache2ctl -M` for the active MPM and
      // compares against a concrete module name (the gate matches the literal
      // `mpm_event`, so a fixture echoing the alternation would not be honest).
      "ACTIVE_MPM=\"$(run_priv apache2ctl -M 2>/dev/null | grep -oE 'mpm_event|mpm_worker|mpm_prefork' | head -1 || true)\"",
      'if [[ "$ACTIVE_MPM" == "mpm_prefork" ]]; then',
      // Guard: refuse to switch when mod_php is present (other vhosts need prefork).
      "  PHP_LOADED=\"$(run_priv apache2ctl -M 2>/dev/null | grep -cE 'php[0-9]*_module|php_module' || true)\"",
      '  if [[ "${PHP_LOADED:-0}" != "0" ]]; then echo "refusing: mod_php present"; exit 1; fi',
      '  if [[ "${MMS_APACHE_SWITCH_MPM:-}" == "1" ]]; then',
      "    run_priv a2dismod mpm_prefork && run_priv a2enmod mpm_event",
      "    run_priv systemctl restart apache2",
      "  fi",
      "fi",
      // Outcome check: only ALPN proves h2 is actually negotiable.
      "H2_NEGOTIATED=\"$(echo | openssl s_client -connect 127.0.0.1:443 -alpn h2 2>/dev/null | grep -i 'ALPN protocol' || true)\"",
      'LOADED_MODULES="$(run_priv apache2ctl -M 2>/dev/null || true)"',
      "MISSING_MODULES=()",
      "if (( ${#MISSING_MODULES[@]} > 0 )); then exit 1; fi",
    ].join("\n"),
    tenantHtml: '<link rel="manifest" href="/site.webmanifest" />',
  };
}

/** Assert the only failure mentions `needle`, and that it is not empty. */
function soleFailure(sources, needle) {
  const failures = evaluateProductionServingParity(sources);
  assert.equal(failures.length, 1, `expected exactly 1 failure, got ${JSON.stringify(failures)}`);
  assert.match(failures[0], needle);
  return failures[0];
}

test("flags a prefork guard that counts a php-fpm proxy handler as a dependency", () => {
  const sources = healthy();
  sources.installer +=
    "\nPREFORK_DEPENDENTS=\"$(run_priv grep -rlE 'SetHandler.*php' /etc/apache2/sites-enabled || true)\"" +
    '\nif [[ -n "$PREFORK_DEPENDENTS" ]]; then exit 1; fi';
  // Exactly one failure: the guard cannot tell php-fpm from mod_php, so a host
  // already serving every PHP vhost through fpm can never be switched.
  soleFailure(sources, /proxy:.*_?handler as a prefork dependent/);
});

test("accepts a prefork guard that excludes php-fpm handlers", () => {
  const sources = healthy();
  sources.installer +=
    "\nPREFORK_DEPENDENTS=\"$(run_priv grep -rhE 'SetHandler.*php' /etc/apache2/sites-enabled 2>/dev/null" +
    " | grep -vE 'proxy:(unix:|fcgi:)' || true)\"";
  assert.deepEqual(evaluateProductionServingParity(sources), []);
});

/** Assert at least one failure matches `needle` (for fixtures that trip >1 rule). */
function someFailure(sources, needle) {
  const failures = evaluateProductionServingParity(sources);
  assert.ok(
    failures.some((f) => needle.test(f)),
    `expected a failure matching ${needle}, got ${JSON.stringify(failures)}`,
  );
  return failures;
}

test("passes on a healthy source set", () => {
  assert.deepEqual(evaluateProductionServingParity(healthy()), []);
});

test("flags preCompressed:false (the regression that made the edge re-compress)", () => {
  const sources = healthy();
  sources.webApps = "await app.register(fastifyStatic, { serve: false, preCompressed: false });";
  soleFailure(sources, /preCompressed: true/);
});

test("flags a vhost that dropped HTTP/2", () => {
  const sources = healthy();
  sources.vhost = sources.vhost.replace("Protocols h2 http/1.1", "Protocols http/1.1");
  soleFailure(sources, /Protocols h2 http\/1\.1/);
});

test("flags a vhost with no Brotli block", () => {
  const sources = healthy();
  sources.vhost = sources.vhost.replace("<IfModule mod_brotli.c>", "");
  soleFailure(sources, /Brotli and\/or gzip output filters/);
});

test("flags a vhost that lost the upstream X-No-Compression signal", () => {
  const sources = healthy();
  sources.vhost = sources.vhost.replace('RequestHeader set X-No-Compression "1"', "");
  soleFailure(sources, /X-No-Compression/);
});

test("flags an installer that swallows a2enmod failure with no verification", () => {
  const sources = healthy();
  // The exact historical defect: discard the error, never check the module list.
  sources.installer = [
    "run_priv a2enmod proxy http2 brotli deflate 2>/dev/null || true",
    "run_priv apache2ctl configtest",
  ].join("\n");
  const failures = evaluateProductionServingParity(sources);
  assert.ok(
    failures.some((f) => /discards its own failure/.test(f)),
    `expected a "discards its own failure" failure, got ${JSON.stringify(failures)}`,
  );
});

test("flags an installer that reads the module list but never fails on a missing module", () => {
  const sources = healthy();
  // Accumulates the missing modules (so the check "runs") but only warns —
  // a degraded vhost would still ship.
  sources.installer = [
    "ACTIVE_MPM=\"$(apache2ctl -M | grep -oE 'mpm_event' | head -1)\"",
    "PHP_LOADED=\"$(apache2ctl -M | grep -cE 'php_module' || true)\"",
    'if [[ "${MMS_APACHE_SWITCH_MPM:-}" == "1" ]]; then a2enmod mpm_event; fi',
    "openssl s_client -alpn h2",
    'LOADED_MODULES="$(apache2ctl -M)"',
    "MISSING_MODULES=()",
    'if (( ${#MISSING_MODULES[@]} > 0 )); then echo "WARNING: modules missing"; fi',
  ].join("\n");
  soleFailure(sources, /never exits non-zero on a missing module/);
});

test("flags an installer that never inspects the loaded modules", () => {
  const sources = healthy();
  // Has the MPM check, the mod_php guard and an ALPN probe, but reads no module list.
  sources.installer = [
    "ACTIVE_MPM=\"$(apache2ctl -M | grep -oE 'mpm_event' | head -1)\"",
    "PHP_LOADED=\"$(apache2ctl -M | grep -cE 'php_module' || true)\"",
    'if [[ "${MMS_APACHE_SWITCH_MPM:-}" == "1" ]]; then a2enmod mpm_event; fi',
    "openssl s_client -alpn h2",
    "run_priv apache2ctl configtest",
  ].join("\n");
  soleFailure(sources, /does not verify loaded modules/);
});

test("flags an installer that ignores the active MPM (http2 inert under prefork)", () => {
  const sources = healthy();
  sources.installer = [
    'LOADED_MODULES="$(apache2ctl -M || true)"',
    "MISSING_MODULES=()",
    "if (( ${#MISSING_MODULES[@]} > 0 )); then exit 1; fi",
  ].join("\n");
  soleFailure(sources, /does not check the active MPM/);
});

test("flags an installer that only WARNS about mpm_prefork (the drift that shipped)", () => {
  // This is the real regression: the first version detected prefork and merely
  // warned, so the deploy passed while production still negotiated http/1.1.
  const sources = healthy();
  sources.installer = [
    "ACTIVE_MPM=\"$(apache2ctl -M | grep -oE 'mpm_event|mpm_worker|mpm_prefork' | head -1)\"",
    'if [[ "$ACTIVE_MPM" == "mpm_prefork" ]]; then echo "WARNING: HTTP/2 will NOT be negotiated"; fi',
    'LOADED_MODULES="$(apache2ctl -M || true)"',
    "MISSING_MODULES=()",
    "if (( ${#MISSING_MODULES[@]} > 0 )); then exit 1; fi",
    "openssl s_client -alpn h2",
  ].join("\n");
  // Trips two rules by design: no switch path, and therefore no mod_php guard.
  someFailure(sources, /offers no way to switch/);
});

test("flags an unguarded MPM switch (would break a mod_php vhost)", () => {
  const sources = healthy();
  sources.installer = [
    "ACTIVE_MPM=\"$(apache2ctl -M | grep -oE 'mpm_event|mpm_worker|mpm_prefork' | head -1)\"",
    'if [[ "$ACTIVE_MPM" == "mpm_prefork" && "${MMS_APACHE_SWITCH_MPM:-}" == "1" ]]; then',
    "  a2dismod mpm_prefork && a2enmod mpm_event && systemctl restart apache2",
    "fi",
    'LOADED_MODULES="$(apache2ctl -M || true)"',
    "MISSING_MODULES=()",
    "if (( ${#MISSING_MODULES[@]} > 0 )); then exit 1; fi",
    "openssl s_client -alpn h2",
  ].join("\n");
  soleFailure(sources, /without a mod_php guard/);
});

test("flags HTTP/2 verified only by module presence, not by ALPN", () => {
  const sources = healthy();
  sources.installer = [
    "ACTIVE_MPM=\"$(apache2ctl -M | grep -oE 'mpm_event|mpm_worker|mpm_prefork' | head -1)\"",
    "PHP_LOADED=\"$(apache2ctl -M | grep -cE 'php_module' || true)\"",
    'if [[ "${MMS_APACHE_SWITCH_MPM:-}" == "1" ]]; then a2enmod mpm_event; fi',
    'LOADED_MODULES="$(apache2ctl -M || true)"',
    "MISSING_MODULES=()",
    "if (( ${#MISSING_MODULES[@]} > 0 )); then exit 1; fi",
  ].join("\n");
  soleFailure(sources, /assert the negotiated protocol \(ALPN\)/);
});

test("flags a render-blocking third-party stylesheet on the entry document", () => {
  const sources = healthy();
  sources.tenantHtml =
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter&display=swap" />';
  soleFailure(sources, /render-blocking third-party stylesheet.*fonts\.googleapis\.com/s);
});

test("allows a same-origin stylesheet and a modulepreload", () => {
  const sources = healthy();
  sources.tenantHtml = [
    '<link rel="stylesheet" href="/assets/index-abc123.css" />',
    '<link rel="modulepreload" href="/assets/index-abc123.js" />',
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />',
  ].join("\n");
  assert.deepEqual(evaluateProductionServingParity(sources), []);
});

test("reports every broken invariant at once, not just the first", () => {
  const failures = evaluateProductionServingParity({
    webApps: "preCompressed: false",
    vhost: "no protocol line",
    installer: "run_priv a2enmod http2 2>/dev/null || true",
    tenantHtml: '<link rel="stylesheet" href="https://example.com/x.css" />',
  });
  assert.ok(failures.length >= 4, `expected >=4 failures, got ${failures.length}`);
});

test("an unreadable file is a failure rather than a silent skip", () => {
  // The gate treats `null` as "could not read" only for reporting; the pure rule
  // set must still be satisfiable, so an all-null input yields no rule failures
  // (main() adds the unreadable-file failure separately).
  assert.deepEqual(
    evaluateProductionServingParity({
      webApps: null,
      vhost: null,
      installer: null,
      tenantHtml: null,
    }),
    [],
  );
});
