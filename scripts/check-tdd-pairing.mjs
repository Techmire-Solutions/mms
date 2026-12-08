#!/usr/bin/env node
/**
 * Advisory TDD pairing reminder (mms-tdd §2).
 *
 * Flags backend domain files (use-cases / services / repositories) that changed
 * without a changed Vitest spec in the same module. It cannot prove test-first
 * ordering — it only makes a missing test visible before the PR opens, which is
 * why it never fails the build unless `--strict` is passed.
 *
 *   node scripts/check-tdd-pairing.mjs
 *   node scripts/check-tdd-pairing.mjs --strict
 *   node scripts/check-tdd-pairing.mjs --base main
 *
 * Env: MMS_CI_BASE (set by scripts/ci/local-ci.sh) is used when --base is absent.
 * Base resolution mirrors scripts/ci/local-ci.sh: explicit ref → MMS_CI_BASE →
 * origin/main → main → master → HEAD~1. With no resolvable base (shallow clone,
 * initial commit) the check reports "skipped" instead of a false "no domain files".
 */
import { execFileSync } from "node:child_process";
import { assertScanDirs, fromRoot } from "./lib/repo-paths.mjs";

const argv = process.argv.slice(2);
const baseFlag = argv.indexOf("--base");
const explicitBase = baseFlag >= 0 ? argv[baseFlag + 1] : process.env.MMS_CI_BASE;
const STRICT = argv.includes("--strict");
/**
 * Blocking for `use-cases/` only: a use-case is where business rules live, so a changed one
 * without a changed spec must fail the build. Repositories stay advisory because a DB-integration
 * spec elsewhere often owns their behaviour.
 */
const STRICT_USE_CASES = argv.includes("--strict-use-cases");

const DOMAIN_RE =
  /^(?:apps\/api\/src\/.+\/(?:use-cases|services|repositories|repository)|packages\/modules\/[^/]+\/src\/backend\/(?:use-cases|services|repository))\//;

// Fail closed: "no domain files" must mean nothing changed, never "the root moved".
assertScanDirs({ "backend source": fromRoot("apps/api/src") }, "TDD pairing");
const TEST_RE = /\.(?:integration\.)?test\.(?:ts|tsx)$/;

const git = (args) => {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
};

const resolveBase = () => {
  if (explicitBase && git(["rev-parse", "--verify", "--quiet", explicitBase]).length === 0) {
    console.warn(
      `TDD pairing (advisory): base '${explicitBase}' not found — falling back to origin/main / HEAD~1.`,
    );
  }
  const candidates = explicitBase ? [explicitBase] : ["origin/main", "main", "master"];
  for (const ref of candidates) {
    const mergeBase = git(["merge-base", "HEAD", ref])[0];
    if (mergeBase) return mergeBase;
  }
  return git(["rev-parse", "HEAD~1"])[0] ?? null;
};

const base = resolveBase();
if (!base) {
  console.log("TDD pairing (advisory): skipped — no base ref (shallow clone or initial commit).");
  process.exit(0);
}

const changed = new Set([
  ...git(["diff", "--name-only", "--diff-filter=ACMR", base]),
  ...git(["diff", "--name-only", "--diff-filter=ACMR", "HEAD"]),
  ...git(["ls-files", "--others", "--exclude-standard"]),
]);

const isTest = (file) => TEST_RE.test(file) || file.endsWith(".spec.ts");
const changedTests = [...changed].filter(isTest);
const domainFiles = [...changed].filter(
  (file) => DOMAIN_RE.test(file) && file.endsWith(".ts") && !isTest(file),
);

const KNOWN_MODULES = [
  "accounting",
  "attendance",
  "audit",
  "contacts",
  "documents",
  "enrollments",
  "examinations",
  "faculty",
  "finance",
  "hasanat",
  "integrations",
  "messaging",
  "notifications",
  "obligations",
  "platform",
  "plugins",
  "questionBank",
  "savedReports",
  "sessions",
  "students",
  "tasks",
  "users",
  "worker",
  "workshops",
];

/** Map backend domain files and specs (`apps/api/src` & `packages/modules/*`) to a canonical module id. */
const moduleOf = (file) => {
  const modPkg = file.match(/^packages\/modules\/([^/]+)\//);
  if (modPkg) {
    const raw = modPkg[1] === "iam" ? "users" : modPkg[1];
    const camel = raw.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    return `apps/api/src/${camel}`;
  }
  if (file.startsWith("apps/api/src/__tests__/")) {
    const rel = file.slice("apps/api/src/__tests__/".length).toLowerCase();
    const found = KNOWN_MODULES.find((mod) => {
      const lower = mod.toLowerCase();
      return (
        rel.startsWith(lower) ||
        rel.includes(`/${lower}`) ||
        rel.includes(`_${lower}`) ||
        rel.includes(lower)
      );
    });
    if (found) {
      return `apps/api/src/${found}`;
    }
  }
  return file.split("/").slice(0, 4).join("/");
};
const basenameOf = (file) =>
  file
    .split("/")
    .pop()
    .replace(/\.(?:integration\.)?test\.(?:ts|tsx)$/, "")
    .replace(/\.ts$/, "");

const unpaired = domainFiles.filter((src) => {
  const module = moduleOf(src);
  const name = basenameOf(src);
  return !changedTests.some(
    (test) =>
      moduleOf(test) === module ||
      basenameOf(test) === name ||
      basenameOf(test).startsWith(`${name}.`) ||
      test.includes(`/${name}.test`),
  );
});

if (domainFiles.length === 0) {
  console.log("✓ TDD pairing (advisory): no backend domain files in the change set.");
  process.exit(0);
}

if (unpaired.length === 0) {
  console.log(
    `✓ TDD pairing (advisory): ${domainFiles.length} domain file(s), ${changedTests.length} spec(s) changed.`,
  );
  process.exit(0);
}

console.warn(
  `⚠️  TDD pairing (advisory): ${unpaired.length} changed backend domain file(s) without a changed spec:`,
);
for (const file of unpaired) console.warn(`   - ${file}`);
console.warn(
  "   Write the failing spec first and record the Red evidence in the PR body (rule mms-tdd §1).",
);
const unpairedUseCases = unpaired.filter((file) => file.includes("/use-cases/"));
if (STRICT_USE_CASES && unpairedUseCases.length > 0) {
  console.error(
    `💥 TDD pairing: ${unpairedUseCases.length} changed use-case file(s) without a changed spec.`,
  );
  process.exit(1);
}
process.exit(STRICT ? 1 : 0);
