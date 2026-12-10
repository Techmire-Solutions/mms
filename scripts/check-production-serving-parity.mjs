#!/usr/bin/env node
/**
 * Gate: the production serving path keeps its performance-critical properties.
 *
 * Why this exists
 * ---------------
 * On 2026-12-09 a Lighthouse run against production scored Performance 50 with
 * LCP 29.0s, while `lighthouserc.cjs` was green (perf ≈ 59, LCP ≈ 6.4s). The gate
 * was not wrong — it measures `vite preview` on localhost, which has **no Apache
 * and no proxy in front of it**. Every property that regressed lived outside what
 * that lab run can observe:
 *
 *   1. `preCompressed` was `false`, so the `.br`/`.gz` siblings the build emits
 *      were ignored and Apache re-compressed every response per request;
 *   2. the vhost template advertised `Protocols h2 http/1.1` and mod_brotli while
 *      the server had neither, and `a2enmod … 2>/dev/null || true` hid the failure;
 *   3. a render-blocking third-party Google Fonts stylesheet sat on the critical
 *      path (~2.05s before first paint, plus ~1.2s per font file).
 *
 * None of those can be caught by a localhost lab run, so they are asserted here
 * as **static invariants over the repository**. This is deliberately not a network
 * probe: CI must not depend on production being reachable, and a probe would only
 * fail *after* the regression shipped. It is the cheapest thing that would have
 * blocked all three defects at PR time.
 *
 * Usage: node scripts/check-production-serving-parity.mjs [--json]
 */

import fs from "node:fs";
import path from "node:path";

import { PATHS } from "./lib/repo-paths.mjs";

const WEB_APP_PLUGIN = path.join(PATHS.api, "src", "plugins", "registerWebApps.ts");
const VHOST_TEMPLATE = path.join(
  PATHS.apps,
  "..",
  "scripts",
  "apache",
  "mmsv2-vhost.conf.template",
);
const VHOST_INSTALLER = path.join(PATHS.apps, "..", "scripts", "apache", "install-mms-vhost.sh");
const TENANT_INDEX = path.join(PATHS.tenantWeb, "index.html");
const ROOT = path.join(PATHS.apps, "..");

/**
 * Evaluate the invariants over already-read file contents.
 *
 * Pure on purpose: the rules are the whole gate, so they are exercised directly by
 * `scripts/ci/production-serving-parity.test.mjs` with no filesystem fixtures. A
 * `null` value means "could not read", which is reported rather than skipped.
 *
 * @param {{webApps: string|null, vhost: string|null, installer: string|null, tenantHtml: string|null}} sources
 * @returns {string[]} human-readable failures (empty when the gate passes)
 */
export function evaluateProductionServingParity({ webApps, vhost, installer, tenantHtml }) {
  const failures = [];

  // --- 1. Precompressed assets are actually served -------------------------
  // The Vite build emits a Brotli + gzip sibling for every compressible asset
  // (vite-plugin-compression2). `preCompressed: false` silently discards them.
  if (webApps !== null && !/preCompressed:\s*true/.test(webApps)) {
    failures.push(
      "apps/api/src/plugins/registerWebApps.ts: SPA static hosting must use `preCompressed: true` — " +
        "the build emits .br/.gz siblings for every compressible asset, and ignoring them makes the " +
        "edge re-compress every response per request",
    );
  }

  // --- 2. The vhost template keeps HTTP/2 and compression enabled ----------
  if (vhost !== null) {
    if (!/Protocols\s+h2\s+http\/1\.1/.test(vhost)) {
      failures.push(
        "scripts/apache/mmsv2-vhost.conf.template: `Protocols h2 http/1.1` is missing from the :443 " +
          "vhost — without it the origin serves HTTP/1.1 only",
      );
    }
    if (!/mod_brotli\.c/.test(vhost) || !/mod_deflate\.c/.test(vhost)) {
      failures.push(
        "scripts/apache/mmsv2-vhost.conf.template: Brotli and/or gzip output filters are missing — " +
          "compressible assets would be served uncompressed at the edge",
      );
    }
    if (!/X-No-Compression/.test(vhost)) {
      failures.push(
        "scripts/apache/mmsv2-vhost.conf.template: the upstream `X-No-Compression` signal is missing, " +
          "which risks double-compression now that Fastify serves precompressed bytes",
      );
    }
  }

  // --- 3. The installer verifies the modules it enables --------------------
  // `a2enmod … 2>/dev/null || true` with nothing checking the result is the
  // specific defect that let production drift: config shipped, modules did not.
  if (installer !== null) {
    const swallowsEnableFailure = installer
      .split("\n")
      .filter((line) => /a2enmod/.test(line) && !/^\s*#/.test(line))
      .some((line) => /\|\|\s*true/.test(line));

    const verifiesLoadedModules =
      /apache2ctl\s+-M/.test(installer) && /MISSING_MODULES/.test(installer);
    const failsOnMissing = /MISSING_MODULES/.test(installer) && /exit\s+1/.test(installer);

    if (swallowsEnableFailure && !verifiesLoadedModules) {
      failures.push(
        "scripts/apache/install-mms-vhost.sh: `a2enmod` discards its own failure and nothing verifies the " +
          "result — this is the exact defect that shipped a vhost with inert HTTP/2 and Brotli blocks",
      );
    }
    if (!verifiesLoadedModules) {
      failures.push(
        "scripts/apache/install-mms-vhost.sh: does not verify loaded modules via `apache2ctl -M` — " +
          "the installer must fail loudly when a required module is absent",
      );
    } else if (!failsOnMissing) {
      failures.push(
        "scripts/apache/install-mms-vhost.sh: reads `apache2ctl -M` but never exits non-zero on a missing " +
          "module — a warning-only check still lets a degraded vhost ship",
      );
    }
    if (!/mpm_(event|worker|prefork)/.test(installer)) {
      failures.push(
        "scripts/apache/install-mms-vhost.sh: does not check the active MPM — `a2enmod http2` succeeds " +
          "under mpm_prefork but HTTP/2 is never negotiated",
      );
    } else {
      // Detecting prefork is not enough: the first version of this check only
      // WARNED, so a deploy passed while production still negotiated http/1.1
      // (verified by ALPN: offering only `h2` fails outright). There must be a
      // switch path AND, because the switch is host-wide, a guard that refuses
      // when mod_php is present.
      if (!/MMS_APACHE_SWITCH_MPM/.test(installer)) {
        failures.push(
          "scripts/apache/install-mms-vhost.sh: detects mpm_prefork but offers no way to switch — a " +
            "warning-only MPM check lets a deploy pass with HTTP/2 inert (this already happened)",
        );
      }
      if (!/php[^_]*_module|mod_php/.test(installer)) {
        failures.push(
          "scripts/apache/install-mms-vhost.sh: switches the MPM without a mod_php guard — other vhosts " +
            "on this host (Moodle) need mpm_prefork, so an unguarded switch can take them down",
        );
      }
      // The guard must separate an in-process handler from php-fpm. A
      // `proxy:unix:…|fcgi://` SetHandler is MPM-agnostic; counting it as a
      // prefork dependency blocked the switch on a host that had ALREADY
      // migrated (production 2026-12-10: php8.4 loaded but unused, every PHP
      // vhost on php8.3-fpm — the refusal cost HTTP/2 for a whole release).
      if (/PREFORK_DEPENDENTS/.test(installer) && !/-vE\s+['"]?proxy:/.test(installer)) {
        failures.push(
          "scripts/apache/install-mms-vhost.sh: counts a php-fpm `proxy:…` handler as a prefork " +
            "dependent — exclude `proxy:unix:`/`proxy:fcgi:` from that grep, or the switch can never " +
            "run on a host that has already migrated to php-fpm",
        );
      }
      // Outcome check: module lists cannot prove h2 is negotiable; only ALPN can.
      if (!/s_client|alpn/i.test(installer)) {
        failures.push(
          "scripts/apache/install-mms-vhost.sh: verifies HTTP/2 only by module presence — assert the " +
            "negotiated protocol (ALPN) instead, because http2_module loads happily under prefork",
        );
      }
    }
  }

  // --- 4. No render-blocking third-party stylesheet on the entry document --
  // Typography is the system stack (see apps/tenant-web/src/index.css); RTL locale
  // families stay on-demand via `ensureLocaleFontsLoaded`. A `<link
  // rel="stylesheet">` to an external origin re-introduces a blocking
  // cross-origin round trip.
  if (tenantHtml !== null) {
    const blocking = [
      ...tenantHtml.matchAll(
        /<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']https?:\/\/([^"'/]+)/gi,
      ),
    ].map((m) => m[1]);
    if (blocking.length > 0) {
      failures.push(
        `apps/tenant-web/index.html: render-blocking third-party stylesheet(s) from ` +
          `${[...new Set(blocking)].join(", ")} — typography is the system stack; ` +
          `keep external font CSS off the critical path`,
      );
    }
  }

  return failures;
}

function main() {
  const sources = {};
  const readOrFail = (file, label, key) => {
    try {
      sources[key] = fs.readFileSync(file, "utf8");
    } catch {
      sources[key] = null;
      unreadable.push(`${label}: cannot read ${path.relative(ROOT, file)}`);
    }
  };
  const unreadable = [];
  readOrFail(WEB_APP_PLUGIN, "SPA static plugin", "webApps");
  readOrFail(VHOST_TEMPLATE, "vhost template", "vhost");
  readOrFail(VHOST_INSTALLER, "vhost installer", "installer");
  readOrFail(TENANT_INDEX, "tenant index.html", "tenantHtml");

  // An unreadable file is a failure, not a skip: a gate that passes because it
  // could not look is worse than no gate.
  const failures = [...unreadable, ...evaluateProductionServingParity(sources)];

  if (process.argv.includes("--json")) {
    process.stdout.write(`${JSON.stringify({ failures }, null, 2)}\n`);
  } else if (failures.length === 0) {
    console.log(
      "✓ production serving parity: precompressed assets served, HTTP/2 + Brotli in the vhost, " +
        "module enablement verified, no blocking third-party font CSS",
    );
  } else {
    console.error(`✗ production serving parity is broken (${failures.length}):`);
    for (const failure of failures) console.error(`    ${failure}`);
    console.error(
      "\nWhy this matters: these properties are invisible to the localhost LHCI lab run, so a " +
        "regression here reaches production with every gate green.\n" +
        "See docs/perf/production-edge-remediation.md.",
    );
  }
  process.exitCode = failures.length === 0 ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
