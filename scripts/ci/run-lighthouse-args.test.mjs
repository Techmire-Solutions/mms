import { test } from "node:test";
import assert from "node:assert/strict";

import { CLEAN_CHROME_FLAGS, lighthouseArgs } from "../perf/run-lighthouse.mjs";

/**
 * The helper passes its argv through a shell (`spawnSync(..., { shell: true })`),
 * so the cookie header and the throttle mode are string-encoded arguments. A stray
 * quote or an unjoined flag list silently turns into a Lighthouse run against the
 * wrong URL — both happened while building the authenticated mode, hence these pins.
 */

const base = { url: "https://example.test/", outPath: "/tmp/lh.json", storageReset: true };

test("defaults to a cold mobile simulate audit", () => {
  const args = lighthouseArgs(base).join(" ");

  assert.match(args, /--form-factor=mobile/);
  assert.match(args, /--throttling-method=simulate/);
  assert.doesNotMatch(args, /--disable-storage-reset/);
  assert.match(args, /--output-path=\/tmp\/lh\.json/);
});

test("MMS_LH_THROTTLE selects the devtools method", () => {
  process.env.MMS_LH_THROTTLE = "devtools";
  try {
    assert.match(lighthouseArgs(base).join(" "), /--throttling-method=devtools/);
  } finally {
    delete process.env.MMS_LH_THROTTLE;
  }
});

test("warm runs keep storage (no reset flag)", () => {
  const args = lighthouseArgs({ ...base, storageReset: false }).join(" ");
  assert.match(args, /--disable-storage-reset/);
});

test("desktop preset replaces the mobile flags", () => {
  const args = lighthouseArgs({ ...base, preset: "desktop" }).join(" ");
  assert.match(args, /--preset=desktop/);
  assert.doesNotMatch(args, /--form-factor=mobile/);
});

test("session cookies are shell-quoted as one argument", () => {
  const extraHeaders = JSON.stringify({ Cookie: "mms_access=abc.def; csrf_token=1234" });
  const args = lighthouseArgs({ ...base, extraHeaders });
  const headerArg = args.find((arg) => arg.startsWith("--extra-headers="));

  assert.ok(headerArg, "expected an --extra-headers argument");
  // Single-quoted so the shell cannot split on the space in the cookie header.
  assert.equal(headerArg, `--extra-headers='${extraHeaders}'`);
});

test("a quote inside the header value is escaped for the shell", () => {
  const args = lighthouseArgs({ ...base, extraHeaders: JSON.stringify({ X: "it's" }) });
  const headerArg = args.find((arg) => arg.startsWith("--extra-headers="));

  assert.equal(headerArg?.endsWith("'"), true);
  assert.match(headerArg ?? "", /'\\''/);
});

test("chrome flags are one well-formed argument and honour extra flags", () => {
  process.env.MMS_LH_EXTRA_CHROME_FLAGS = "--ignore-certificate-errors";
  try {
    const args = lighthouseArgs(base);
    const flags = args.find((arg) => arg.startsWith("--chrome-flags="));
    assert.ok(flags, "expected a --chrome-flags argument");
    assert.equal(flags, `--chrome-flags="${CLEAN_CHROME_FLAGS} --ignore-certificate-errors"`);
    assert.doesNotMatch(flags, /\.trim\(\)/, "the join must not leak source text");
    assert.match(flags, /--disable-extensions/);
  } finally {
    delete process.env.MMS_LH_EXTRA_CHROME_FLAGS;
  }
});
