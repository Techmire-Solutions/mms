#!/usr/bin/env node
/**
 * MMS Drawer architecture ratchets.
 *
 * One drawer shell, one archive/restore chrome path, one lazy-overlay boundary.
 * `DetailDrawerShell` owns side/size, the Radix Sheet <-> vaul Drawer switch, focus,
 * and — since the DRY pass — the derived soft-delete chrome. These ratchets stop a
 * future edit from re-forking any of it:
 *
 * 1. Raw sheet/drawer primitives stay behind the shell: no `SheetContent` /
 *    `DrawerContent` / `@mms/ui` `Sheet` / `Drawer` imports outside `packages/ui`
 *    and the shell itself.
 * 2. Archive chrome is derived, not rebuilt: no module/app file constructs
 *    `DetailDrawerArchivedBanner` + `isArchived` inline for its header. The
 *    `archived` prop is the single path (body-hosted banners and the two reviewed
 *    exceptions are allowlisted).
 * 3. `DetailDrawerShell.RestoreOrEditAction` is the one restore/edit affordance in a
 *    drawer header — no re-implemented restore/edit buttons.
 * 4. Lazily-loaded drawer overlays use `DetailDrawerOverlay` rather than an ad-hoc
 *    `Suspense fallback={<ModuleDrawerLoadingSkeleton …/>}`, so the fallback cannot
 *    drift from the drawer's real size/side.
 * 5. Resize logic lives in the shell: modules never add their own drawer resize
 *    handle, hook, or persisted size key.
 *
 * Usage: node scripts/check-drawer-architecture.mjs [--json]
 * Norms: mms-dry.mdc §1-§2, mms-shared-ui.mdc, mms-module-architecture.mdc §3.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertScanDirs } from "./lib/repo-paths.mjs";

const IGNORED = /(^|\/)(node_modules|dist|coverage|\.turbo)\//;
const SOURCE_EXT = /\.(ts|tsx)$/;
const TEST_FILE = /\.(test|spec)\.(ts|tsx)$/;

/** Relative scan roots, resolved against a given repo root. */
const SCAN_ROOT_PATHS = [
  { label: "tenant-web src", rel: "apps/tenant-web/src" },
  { label: "platform-web src", rel: "apps/platform-web/src" },
  { label: "fe-core src", rel: "packages/fe-core/src" },
  { label: "ui src", rel: "packages/ui/src" },
  { label: "modules src", rel: "packages/modules" },
];

/** The shell and the primitives it is built from legitimately touch raw sheet/drawer parts. */
const RAW_PRIMITIVE_ALLOWLIST = new Set([
  "packages/ui/src/drawer/Drawer.tsx",
  "packages/ui/src/sheet/Sheet.tsx",
  "packages/ui/src/modal/Modal.tsx",
  "packages/fe-core/src/components/DetailDrawerShell.tsx",
  "packages/fe-core/src/components/MobileSidebarDrawer.tsx",
]);

/**
 * Files that legitimately construct a `DetailDrawerArchivedBanner` themselves.
 * Each was reviewed: they host the banner in the body / `archiveBanner` slot
 * (a different position from `headerExtra`), or own a localized title the shell
 * contract does not model. Anything not listed here must use the `archived` prop.
 */
const ARCHIVE_BANNER_ALLOWLIST = new Set([
  "packages/fe-core/src/components/DetailDrawerShell.tsx",
  "packages/fe-core/src/components/DetailDrawerArchiveChrome.tsx",
  // Body-hosted banner with a custom title (below the header, not in it).
  "packages/modules/tasks/src/frontend/tenant/components/TaskDetailDrawer.tsx",
  "packages/modules/workshops/src/frontend/tenant/components/WorkshopDetailDrawer.tsx",
  // Read-only drawer: `archiveBanner` slot, no restore/edit action.
  "packages/modules/messaging/src/frontend/tenant/components/MessagingDetail.tsx",
  // Multi-button action cluster (restore/print/edit/reverse) + status badge row;
  // the single-action `archived` contract cannot express it.
  "packages/modules/accounting/src/frontend/tenant/JournalEntryDetail.tsx",
  // Module chrome wrappers that own their localized title/reason composition.
  "packages/modules/contacts/src/frontend/tenant/components/ContactArchivedBanner.tsx",
  "packages/modules/contacts/src/frontend/tenant/components/detail/ContactDetailDrawerChrome.tsx",
  "packages/modules/students/src/frontend/tenant/components/StudentDetailHeaderActions.tsx",
  "packages/modules/faculty/src/frontend/tenant/components/FacultyDetail.tsx",
  "packages/modules/enrollments/src/frontend/tenant/components/EnrollmentDetail.tsx",
]);

/**
 * Files allowed to keep an explicit restore/edit affordance, because their header
 * also carries unrelated controls (print, ID card, message actions, tab bar) that
 * the shell's single-action `archived` contract cannot model. Each was reviewed.
 */
const RESTORE_EDIT_ALLOWLIST = new Set([
  "packages/ui/src/app/DetailDrawerRestoreOrEditAction.tsx",
  "packages/fe-core/src/components/DetailDrawerArchiveChrome.tsx",
  "packages/fe-core/src/components/DetailDrawerShell.tsx",
  // Header also carries a Print Voucher button.
  "packages/modules/hasanat/src/frontend/tenant/components/DistributionDetail.tsx",
  // Header also carries a Print ID Card button.
  "packages/modules/faculty/src/frontend/tenant/components/FacultyDetail.tsx",
  // Header also carries a Print ID Card button.
  "packages/modules/students/src/frontend/tenant/components/StudentDetailHeaderActions.tsx",
  // Read-only restore-only drawer (no edit affordance at all).
  "packages/modules/enrollments/src/frontend/tenant/components/EnrollmentDetail.tsx",
  // Header also carries a Print Voucher button.
  "packages/modules/workshops/src/frontend/tenant/components/WorkshopDetailDrawer.tsx",
  // Header also carries a tab bar / profile actions.
  "packages/modules/contacts/src/frontend/tenant/components/detail/ContactDetailDrawerChrome.tsx",
  // Header also carries audience message actions.
  "packages/modules/sessions/src/frontend/tenant/components/SessionDetail.tsx",
]);

function* walk(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const abs = path.join(dir, entry.name);
    if (IGNORED.test(`${abs}/`)) continue;
    if (entry.isDirectory()) yield* walk(abs);
    else if (entry.isFile() && SOURCE_EXT.test(entry.name)) yield abs;
  }
}

// --- Rule 1: raw sheet/drawer primitives stay behind the shell -------------
const RAW_IMPORT = /import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*["']@mms\/ui["']/g;
const RAW_NAMES =
  /\b(Sheet|SheetContent|SheetTrigger|SheetHeader|SheetFooter|Drawer|DrawerContent|DrawerTrigger|DrawerHeader|DrawerFooter)\b/;

// --- Rule 2/3: derived archive chrome, single restore/edit affordance ------
const BANNER_NAME = /\bDetailDrawerArchivedBanner\b/;
const RESTORE_EDIT_NAME = /\bDetailDrawerRestoreOrEditAction\b/;
const IS_ARCHIVED = /\bisArchived\b/;

// --- Rule 4: lazy drawer overlays use the shared boundary ------------------
const ADHOC_DRAWER_SUSPENSE = /Suspense[^>]*fallback=\{[^}]*ModuleDrawerLoadingSkeleton/;

/** The shared boundary itself is the one legitimate ad-hoc Suspense for a drawer. */
const OVERLAY_ALLOWLIST = new Set(["packages/fe-core/src/components/DetailDrawerOverlay.tsx"]);

// --- Rule 5: resize lives in the shared shell ------------------------------
const RESIZE_LOGIC =
  /data-slot=["']drawer-resize-handle["']|useDetailDrawerResize|detailDrawerResize|mms\.detailDrawer\./;
const RESIZE_ALLOWLIST = new Set([
  "packages/fe-core/src/components/DetailDrawerShell.tsx",
  "packages/fe-core/src/components/useDetailDrawerResize.ts",
  "packages/fe-core/src/components/detailDrawerResize.ts",
]);

/**
 * Scans a repo root and returns every drawer-architecture violation.
 * Exported so `scripts/ci/check-drawer-architecture.test.mjs` can drive it
 * against fixtures; the CLI wrapper below only formats and exits.
 *
 * @param {string} root absolute path to the repo root
 * @returns {{rule: string, file: string, line: number, message: string}[]}
 */
export function findDrawerViolations(root) {
  const findings = [];
  const report = (rule, file, message, line) => {
    findings.push({ rule, file, line, message });
  };

  const seen = new Set();
  for (const { rel: rootRel } of SCAN_ROOT_PATHS) {
    for (const abs of walk(path.join(root, rootRel))) {
      const file = path.relative(root, abs).split(path.sep).join("/");
      if (seen.has(file) || TEST_FILE.test(file)) continue;
      seen.add(file);

      const source = fs.readFileSync(abs, "utf8");
      const lines = source.split("\n");

      // Rule 1 — raw primitive imports.
      if (!RAW_PRIMITIVE_ALLOWLIST.has(file)) {
        for (const match of source.matchAll(RAW_IMPORT)) {
          const names = match[1];
          if (RAW_NAMES.test(names)) {
            const line = source.slice(0, match.index).split("\n").length;
            report(
              "raw-drawer-primitive",
              file,
              `imports raw sheet/drawer primitives from @mms/ui (${names.trim().replace(/\s+/g, " ")}); use DetailDrawerShell instead`,
              line,
            );
          }
        }
      }

      // Rule 2 — hand-rebuilt archive banner next to isArchived.
      if (
        BANNER_NAME.test(source) &&
        IS_ARCHIVED.test(source) &&
        !ARCHIVE_BANNER_ALLOWLIST.has(file)
      ) {
        const line = lines.findIndex((l) => BANNER_NAME.test(l)) + 1;
        report(
          "inline-archive-banner",
          file,
          "rebuilds the drawer archive banner next to isArchived; pass the shell's `archived` prop instead",
          line,
        );
      }

      // Rule 3 — bespoke restore/edit affordance.
      if (
        RESTORE_EDIT_NAME.test(source) &&
        !file.includes("DetailDrawerArchiveChrome") &&
        !RESTORE_EDIT_ALLOWLIST.has(file)
      ) {
        const line = lines.findIndex((l) => RESTORE_EDIT_NAME.test(l)) + 1;
        report(
          "bespoke-restore-edit",
          file,
          "builds its own drawer restore/edit action; use `archived` or DetailDrawerShell.RestoreOrEditAction",
          line,
        );
      }

      // Rule 4 — ad-hoc drawer Suspense fallback.
      if (ADHOC_DRAWER_SUSPENSE.test(source) && !OVERLAY_ALLOWLIST.has(file)) {
        const line = lines.findIndex((l) => ADHOC_DRAWER_SUSPENSE.test(l)) + 1;
        report(
          "adhoc-drawer-suspense",
          file,
          "wraps a lazy drawer in an ad-hoc Suspense + ModuleDrawerLoadingSkeleton; use DetailDrawerOverlay",
          line,
        );
      }

      // Rule 5 — module-local drawer resize.
      if (RESIZE_LOGIC.test(source) && !RESIZE_ALLOWLIST.has(file)) {
        const line = lines.findIndex((l) => RESIZE_LOGIC.test(l)) + 1;
        report(
          "module-local-resize",
          file,
          "implements drawer resizing outside DetailDrawerShell; the shell owns the handle and persistence",
          line,
        );
      }
    }
  }
  return findings;
}

// --- CLI -------------------------------------------------------------------
// Guarded so importing `findDrawerViolations` from a test never scans/exits.
const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (invokedDirectly) {
  const ROOT = process.cwd();
  // Fail closed: never report clean drawer architecture on an empty scan.
  assertScanDirs(
    Object.fromEntries(SCAN_ROOT_PATHS.map((r) => [r.label, path.join(ROOT, r.rel)])),
    "drawer architecture",
  );

  const findings = findDrawerViolations(ROOT);
  const asJson = process.argv.includes("--json");
  if (asJson) {
    console.log(JSON.stringify({ ok: findings.length === 0, findings }, null, 2));
  } else if (findings.length === 0) {
    console.log("drawer architecture: OK (no forked drawer chrome)");
  } else {
    console.error(`drawer architecture: ${findings.length} violation(s)\n`);
    for (const f of findings) {
      console.error(`  ${f.file}:${f.line}  [${f.rule}]`);
      console.error(`    ${f.message}\n`);
    }
    console.error("Norms: mms-dry.mdc §1-§2 · mms-shared-ui.mdc · mms-module-architecture.mdc §3");
  }
  process.exit(findings.length === 0 ? 0 : 1);
}
