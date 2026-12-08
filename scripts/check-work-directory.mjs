#!/usr/bin/env node
/**
 * MMS Work Directory convergence ratchets.
 *
 * Enforces the unified Work Directory architecture:
 * 1. Zero imports of the retired ModuleStandardBulkActionBar adapter.
 * 2. Zero imports of retired useWorkDirectoryController / ModuleWorkDirectoryShell.
 * 3. Zero CSS dual-rendering (e.g. md:hidden / md:block) in directory *List.tsx files.
 * 4. Zero selectedCount: 0 shortcut stubs in converged tenant page controllers.
 * 5. Zero hand-rolled <Table>/<table> data tables in tenant/platform features outside the
 *    reviewed allowlist — directories and catalogs use DataTable / WorkBatchTable.
 * 6. Zero outer `<EntityCard` shells in Work-directory card composites — use DirectoryCard
 *    (EntityCard remains the primitive under DirectoryCard / *CardHeader slots).
 * 7. Zero imports of the retired ModuleEntityIoToolbar per-tab IO row — PageHeader owns
 *    Create/Import/Export (single owner; no duplicate tab-level IO chrome).
 * 8. Zero unsized table columns: every `DataTableColumn` / `WorkBatchTableColumn` literal
 *    (`{ id: "…", …, render }`) declares a `kind` (preferred) or a `width`, so no column
 *    collapses to an equal share of the table. Registry-built columns are covered by
 *    `packages/contracts/src/__tests__/moduleColumnRegistryKinds.test.ts`.
 * 9. Gold-standard table header (Sessions is the reference): `ModuleWorkToolbar` and the
 *    `DataTable` header expose ONLY Search · Filters · Show Deleted | View toggle ·
 *    Columns. IO (Create/Import/Export/Refresh), density, status pills, inline date
 *    ranges and the retired `WorkTaskToolbar` / `WorkListFiltersScaffold` wrappers are
 *    banned — typecheck alone is not enough if a future edit re-opens the primitive.
 * 10. One 3-dot row-action menu: no inline `<Button>` inside a `renderRowActions` block;
 *     `*RowActions*` / `*ActionButtons*` components must compose `RowActionsMenu` /
 *     `ModuleRowActionsMenu` / `DataTableRowActions`; action-column width overrides and
 *     bespoke overflow triggers outside the shared primitive are banned.
 *
 * Spec: docs/superpowers/specs/2026-09-24-work-directory-convergence-design.md §5
 * Norms: mms-module-architecture.mdc §3/§7, mms-dry.mdc §1.
 */
import fs from "node:fs";
import path from "node:path";
import { assertScanDirs } from "./lib/repo-paths.mjs";

const ROOT = process.cwd();
// Live console trees only. `apps/platform-web/src/tenant/**` was removed on 2026-11-27, so policing it
// would just encode dead paths.
const FE_SRC_ROOTS = [
  { label: "tenant-web src", dir: path.join(ROOT, "apps/tenant-web/src") },
  { label: "platform-web src/platform", dir: path.join(ROOT, "apps/platform-web/src/platform") },
  { label: "iam tenant src", dir: path.join(ROOT, "packages/modules/iam/src/frontend/tenant") },
];

// Fail closed: never report a clean work-directory convergence on an empty scan.
assertScanDirs(
  Object.fromEntries(FE_SRC_ROOTS.map((root) => [root.label, root.dir])),
  "work directory",
);

const IGNORED = /(^|\/)(node_modules|dist|coverage|\.turbo)\//;
const SOURCE_EXT = /\.(ts|tsx)$/;
const TEST_FILE = /\.(test|spec)\.(ts|tsx)$/;

function walk(dir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full).split(path.sep).join("/");
    if (IGNORED.test(`${rel}/`)) continue;
    if (entry.isDirectory()) walk(full, out);
    else if (SOURCE_EXT.test(entry.name)) out.push(rel);
  }
  return out;
}

const files = FE_SRC_ROOTS.flatMap((root) => walk(root.dir));

/** Module packages live outside the app roots above; scan their frontend trees too. */
const MODULE_FE_FILES = (() => {
  const modulesDir = path.join(ROOT, "packages/modules");
  let moduleDirs = [];
  try {
    moduleDirs = fs
      .readdirSync(modulesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(modulesDir, entry.name, "src", "frontend"));
  } catch {
    return [];
  }
  return moduleDirs.flatMap((dir) => walk(dir));
})();
assertScanDirs(
  [{ label: "packages/modules frontend", dir: path.join(ROOT, "packages/modules") }],
  "work directory",
);

/**
 * The gold toolbar primitive: these files define the header surface. The regex catches a
 * re-added slot even before a consumer uses it.
 */
const GOLD_TOOLBAR_FILES = [
  "packages/fe-core/src/components/ModuleWorkToolbar.tsx",
  "packages/fe-core/src/components/moduleWorkToolbarTypes.ts",
  "packages/fe-core/src/components/data-table/DataTable.tsx",
  "packages/fe-core/src/components/data-table/dataTableTypes.ts",
];
const GOLD_FORBIDDEN_SLOT =
  /\b(densityToggle|primaryAction|toolbarExtras|showExportInTrash|statusFilter|dateRange)\b/;
const RETIRED_TOOLBAR_IMPORT = /\b(WorkTaskToolbar|WorkListFiltersScaffold)\b/;

const retiredBulkBarImports = [];
const retiredShellImports = [];
const retiredIoToolbarImports = [];
const retiredToolbarImports = [];
const goldToolbarSurfaceSites = [];
const inlineRowActionSites = [];
const unsharedActionComponentSites = [];
const customActionColumnSites = [];
const bespokeRowActionTriggerSites = [];
const cssDualRenderSites = [];
const stubShortcutSites = [];
const rawTableSites = [];
const entityCardOuterSites = [];
const unsizedColumnSites = [];

const COLUMN_TYPE = /\b(DataTableColumn|WorkBatchTableColumn)\b/;
const COLUMN_LITERAL_OPEN = /\{\s*id:\s*["'`]([^"'`]+)["'`]/g;

/** Index of the `}` closing the object literal opened at `start`, or -1. */
function objectLiteralEnd(source, start) {
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Column literal ids (objects with `id` + `render`) that declare neither `kind` nor `width`. */
function findUnsizedColumns(source) {
  const unsized = [];
  for (const match of source.matchAll(COLUMN_LITERAL_OPEN)) {
    const end = objectLiteralEnd(source, match.index);
    if (end < 0) continue;
    const body = source.slice(match.index, end);
    if (!/\brender\s*[:(]/.test(body)) continue;
    if (/\b(kind|width)\s*:/.test(body)) continue;
    unsized.push(match[1]);
  }
  return unsized;
}

/**
 * Structured report, ledger, editor, matrix, and print tables: rows are not a filterable
 * directory, so search / card view / column toggles do not apply. Review before adding.
 */
const RAW_TABLE_ALLOWLIST = new Set([
  "apps/tenant-web/src/platform/features/design-system/components/DesignSystemGallery.tsx",
  "apps/tenant-web/src/tenant/features/accounting/components/AccountingDashboardCharts.tsx",
  "apps/tenant-web/src/tenant/features/accounting/components/CashFlowStatementPanel.tsx",
  "apps/tenant-web/src/tenant/features/accounting/components/FinancialReportSection.tsx",
  "apps/tenant-web/src/tenant/features/accounting/components/JournalEntryDetailLines.tsx",
  "apps/tenant-web/src/tenant/features/accounting/components/JournalEntryLinesEditor.tsx",
  "apps/tenant-web/src/tenant/features/accounting/components/TrialBalance.tsx",
  "apps/tenant-web/src/tenant/features/accounting/components/TrialBalanceTypeGroup.tsx",
  "apps/tenant-web/src/tenant/features/attendance/components/MarkAttendanceTableView.tsx",
  "apps/tenant-web/src/tenant/features/contacts/components/ContactsSyncConflictDiffBody.tsx",
  "apps/tenant-web/src/tenant/features/enrollments/components/EnrollmentReports.tsx",
  "apps/tenant-web/src/tenant/features/hasanat/components/RedemptionTable.tsx",
  "packages/modules/obligations/src/frontend/tenant/components/ObligationsRepDuesSection.tsx",
  "packages/modules/obligations/src/frontend/tenant/components/ObligationsWakalaSummarySection.tsx",
  "apps/tenant-web/src/tenant/features/obligations/components/detail/ObligationCollectionDistributionsSection.tsx",
  "apps/tenant-web/src/tenant/features/question-bank/components/PrintablePaper.tsx",
  "apps/tenant-web/src/tenant/features/reports/components/ContactReport.tsx",
  "apps/tenant-web/src/tenant/features/reports/components/QuestionBankSummaryDataGrid.tsx",
  "packages/modules/iam/src/frontend/tenant/components/PermissionMatrixDesktopTable.tsx",
]);

/**
 * Outer `<EntityCard` allowed only for intentional non-Work tiles whose filenames
 * match the Work-card composite ratchet (`*Card*.tsx` / `*CardsView.tsx`):
 * - MarkAttendanceStudentCard — workshop form card (not a directory row)
 *
 * Report statement cards (TB, cashbook, GL, wakala, rep dues)
 * use ReportMoneyCard / ReportMoneyCardsGrid — they no longer need this allowlist.
 * Other report/workshop tiles with non-matching filenames never hit this check.
 * New Work/setup *Card* composites must use DirectoryCard.
 */
const ENTITY_CARD_OUTER_ALLOWLIST = new Set([
  "apps/tenant-web/src/tenant/features/attendance/components/MarkAttendanceStudentCard.tsx",
]);

const WORK_CARD_COMPOSITE = /(CardItem\.tsx|Card\.tsx|ListCards\.tsx|CardsView\.tsx|Cards\.tsx)$/;
const WORK_CARD_SLOT =
  /(CardHeader|CardActions|CardMetadata|CardSections|CardAnswer|CardInfo|CardItem\.test)/;

function isWorkCardCompositeFile(rel) {
  const base = path.basename(rel);
  if (!rel.endsWith(".tsx") || TEST_FILE.test(rel)) return false;
  if (WORK_CARD_SLOT.test(base)) return false;
  return WORK_CARD_COMPOSITE.test(base);
}

const CONVERGED_MODULES = new Set([
  "contacts",
  "students",
  "faculty",
  "sessions",
  "enrollments",
  "finance",
  "hasanat",
  "obligations",
  "question-bank",
]);

for (const rel of files) {
  const content = fs.readFileSync(path.join(ROOT, rel), "utf8");

  if (!TEST_FILE.test(rel)) {
    if (/ModuleStandardBulkActionBar/.test(content)) {
      retiredBulkBarImports.push(rel);
    }
    if (/ModuleWorkDirectoryShell|useWorkDirectoryController/.test(content)) {
      retiredShellImports.push(rel);
    }
    if (/ModuleEntityIoToolbar/.test(content)) {
      retiredIoToolbarImports.push(rel);
    }

    const isController = /(PageController|PageState)\.ts$/.test(rel);
    if (isController) {
      const match = rel.match(/tenant\/features\/([^/]+)\//);
      const isConverged =
        (match && CONVERGED_MODULES.has(match[1])) ||
        rel.startsWith("packages/modules/iam/src/frontend/tenant/");
      if (isConverged) {
        if (/selectedCount:\s*0\b/.test(content)) {
          stubShortcutSites.push(rel);
        }
      }
    }
  }

  const isFeatureSource =
    (rel.startsWith("apps/tenant-web/src/tenant/features/") ||
      rel.startsWith("apps/tenant-web/src/platform/") ||
      rel.startsWith("packages/modules/iam/src/frontend/tenant/")) &&
    rel.endsWith(".tsx") &&
    !TEST_FILE.test(rel);
  if (isFeatureSource && /<(Table|table)[\s>]/.test(content) && !RAW_TABLE_ALLOWLIST.has(rel)) {
    rawTableSites.push(rel);
  }

  // Every table column literal is sized (kind preferred, width allowed)
  if (!TEST_FILE.test(rel) && COLUMN_TYPE.test(content)) {
    for (const id of findUnsizedColumns(content)) {
      unsizedColumnSites.push(`${rel} (column "${id}")`);
    }
  }

  // Work-directory card composites must use DirectoryCard, not outer <EntityCard>
  if (
    isFeatureSource &&
    isWorkCardCompositeFile(rel) &&
    !ENTITY_CARD_OUTER_ALLOWLIST.has(rel) &&
    /<EntityCard[\s>/]/.test(content)
  ) {
    entityCardOuterSites.push(rel);
  }

  // Gold header: retire the two wrapper components everywhere (apps + modules).
  if (!TEST_FILE.test(rel) && RETIRED_TOOLBAR_IMPORT.test(content)) {
    retiredToolbarImports.push(rel);
  }

  // Check tenant feature directory *List.tsx for CSS dual-rendering (table/cards rendered simultaneously via CSS)
  if (
    (rel.startsWith("apps/tenant-web/src/tenant/features/") ||
      rel.startsWith("packages/modules/iam/src/frontend/tenant/")) &&
    rel.endsWith("List.tsx") &&
    !TEST_FILE.test(rel)
  ) {
    if (
      /\bmd:hidden\b/.test(content) &&
      (/\bmd:block\b/.test(content) ||
        /\bmd:flex\b/.test(content) ||
        /\bhidden\s+md:/.test(content))
    ) {
      cssDualRenderSites.push(rel);
    }
  }
}

for (const rel of MODULE_FE_FILES) {
  if (TEST_FILE.test(rel)) continue;
  const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
  if (RETIRED_TOOLBAR_IMPORT.test(content)) retiredToolbarImports.push(rel);
}

for (const rel of GOLD_TOOLBAR_FILES) {
  const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
  const match = content.match(GOLD_FORBIDDEN_SLOT);
  if (match) goldToolbarSurfaceSites.push(`${rel} (${match[1]})`);
}

/** Extract every `prop={…}` block from source with brace/string awareness. */
function jsxPropBlocks(source, propName) {
  const blocks = [];
  const re = new RegExp(`${propName}\\s*=\\s*\\{`, "g");
  let match;
  while ((match = re.exec(source)) !== null) {
    let depth = 1;
    let quote = null;
    let i = re.lastIndex;
    for (; i < source.length; i++) {
      const ch = source[i];
      if (quote) {
        if (ch === "\\") i++;
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch;
        continue;
      }
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) break;
      }
    }
    blocks.push(source.slice(match.index, i + 1));
  }
  return blocks;
}

const ACTION_COMPONENT_DECL =
  /export\s+(?:const|function)\s+[A-Za-z0-9_]*(?:RowActions|ActionButtons)[A-Za-z0-9_]*/;
const SHARED_ACTION_MENU = /(?:RowActionsMenu|ModuleRowActionsMenu|DataTableRowActions)/;
const BESPOKE_ACTION_TRIGGER = /\b(?:MoreHorizontal|Ellipsis)\b/;
const ACTION_COLUMN_OVERRIDE = /\b(?:actionsWidth|actionsHeaderClassName|actionsCellClassName)\b/;

for (const rel of [...new Set([...files, ...MODULE_FE_FILES])]) {
  if (TEST_FILE.test(rel)) continue;
  const content = fs.readFileSync(path.join(ROOT, rel), "utf8");

  for (const block of jsxPropBlocks(content, "renderRowActions")) {
    if (/<Button[\s>]/.test(block)) inlineRowActionSites.push(rel);
  }

  if (ACTION_COMPONENT_DECL.test(content) && !SHARED_ACTION_MENU.test(content)) {
    unsharedActionComponentSites.push(rel);
  }

  if (ACTION_COLUMN_OVERRIDE.test(content)) customActionColumnSites.push(rel);
  if (BESPOKE_ACTION_TRIGGER.test(content)) bespokeRowActionTriggerSites.push(rel);
}

const checks = [
  {
    name: "Retired ModuleStandardBulkActionBar imports",
    count: retiredBulkBarImports.length,
    violators: retiredBulkBarImports,
    norm: "mms-dry.mdc §1",
  },
  {
    name: "Retired ModuleWorkDirectoryShell / useWorkDirectoryController imports",
    count: retiredShellImports.length,
    violators: retiredShellImports,
    norm: "mms-module-architecture.mdc §3",
  },
  {
    name: "Retired ModuleEntityIoToolbar imports (PageHeader owns module IO)",
    count: retiredIoToolbarImports.length,
    violators: retiredIoToolbarImports,
    norm: "mms-module-architecture.mdc §2",
  },
  {
    name: "Retired WorkTaskToolbar / WorkListFiltersScaffold imports (gold header SSOT)",
    count: retiredToolbarImports.length,
    violators: retiredToolbarImports,
    norm: "mms-module-architecture.md §2 (table header)",
  },
  {
    name: "Non-gold slots on the shared table header (Search · Filters · Show Deleted | View · Columns only)",
    count: goldToolbarSurfaceSites.length,
    violators: goldToolbarSurfaceSites,
    norm: "mms-module-architecture.md §2 (table header)",
  },
  {
    name: "Inline buttons in a renderRowActions block (use the shared 3-dot RowActionsMenu)",
    count: inlineRowActionSites.length,
    violators: inlineRowActionSites,
    norm: "mms-module-architecture.md §3 (row actions)",
  },
  {
    name: "Row-action components not composed on the shared action menu",
    count: unsharedActionComponentSites.length,
    violators: unsharedActionComponentSites,
    norm: "mms-module-architecture.md §3 (row actions)",
  },
  {
    name: "Custom action-column widths (use WORK_TABLE_ACTIONS_WIDTH defaults)",
    count: customActionColumnSites.length,
    violators: customActionColumnSites,
    norm: "mms-module-architecture.md §3 (row actions)",
  },
  {
    name: "Bespoke overflow/ellipsis triggers outside the shared action menu",
    count: bespokeRowActionTriggerSites.length,
    violators: bespokeRowActionTriggerSites,
    norm: "mms-module-architecture.md §3 (row actions)",
  },
  {
    name: "CSS dual-render in directory *List.tsx",
    count: cssDualRenderSites.length,
    violators: cssDualRenderSites,
    norm: "mms-module-architecture.mdc §3 (viewMode SSOT)",
  },
  {
    name: "selectedCount: 0 shortcut stubs in converged controllers",
    count: stubShortcutSites.length,
    violators: stubShortcutSites,
    norm: "mms-module-architecture.mdc §7",
  },
  {
    name: "Hand-rolled data tables outside the reviewed allowlist (use DataTable / WorkBatchTable)",
    count: rawTableSites.length,
    violators: rawTableSites,
    norm: "mms-dry.mdc §1 (Data tables)",
  },
  {
    name: "Outer EntityCard in Work card composites (use DirectoryCard)",
    count: entityCardOuterSites.length,
    violators: entityCardOuterSites,
    norm: "mms-module-architecture.mdc §7 (DirectoryCard SSOT)",
  },
  {
    name: "Table columns without a kind or width (add `kind` from MODULE_COLUMN_KINDS)",
    count: unsizedColumnSites.length,
    violators: unsizedColumnSites,
    norm: "mms-module-architecture.mdc §3 (Column Layout SSOT)",
  },
];

let failures = 0;
for (const check of checks) {
  const mark = check.count === 0 ? "✓" : "✗";
  console.log(`${mark} ${check.name}: ${check.count}  [${check.norm}]`);
  if (check.count > 0) {
    failures++;
    for (const site of check.violators) {
      console.log(`      ${site}`);
    }
  }
}

console.log("");
if (failures > 0) {
  console.error(`💥 ${failures} Work Directory convergence check(s) failed.`);
  process.exit(1);
}

console.log(
  `✅ All Work Directory convergence checks passed (scanned ${files.length} frontend files across ` +
    `${FE_SRC_ROOTS.length} roots).`,
);
