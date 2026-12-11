/**
 * Per-file measurements behind scripts/check-code-norms.mjs, shared by the
 * full-tree scan and the `--changed` per-file comparison.
 */

export const SCAN_DIRS = [
  // P7 split: apps/frontend retired into apps/tenant-web + apps/platform-web.
  "apps/tenant-web/src",
  "apps/platform-web/src",
  "apps/api/src",
  "packages/contracts/src",
  "packages/db/src",
  "packages/be-core/src",
  "packages/fe-core/src",
  "packages/ui/src",
  "packages/modules/accounting/src",
  "packages/modules/iam/src",
  // Design tokens moved to the shared Tailwind package; the inert-`@theme`
  // namespace check walks CSS under every SCAN_DIR, so it must include this one
  // or the token file would silently stop being covered.
  "tooling/tailwind-config",
];
export const IGNORED = /(^|\/)(node_modules|dist|coverage|\.turbo)\//;
export const SOURCE_EXT = /\.(ts|tsx)$/;
export const TEST_FILE = /\.(test|spec)\.(ts|tsx)$/;
/** The hard ceiling from mms-structure-naming.md §3. */
export const HARD_LIMIT = 300;
/** Generated split of the English dictionary: keys are data, not authored code. */
const GENERATED_TRANSLATION_PACK =
  /\/i18n\/appTranslationsEn(?:Core|CoreDeferred|Modules|PlatformModules|DashboardModules|FinanceModules|ContactsModules|AttendanceModules|MessagingModules|StudentsModules|FacultyModules|SessionsModules|UsersModules|ExaminationsModules|QuestionBankModules|ObligationsModules|TasksModules|WorkshopsModules|HasanatModules|EnrollmentsModules|BackupModules)\.ts$/;

/** True when `rel` is a generated English split translation dictionary. */
export function isGeneratedTranslationPack(rel) {
  return GENERATED_TRANSLATION_PACK.test(rel);
}
/**
 * Generated contract data: the runtime route table emitted by
 * `scripts/generate-runtime-contract.mjs` from `rootContract`. One line per route
 * is the point (it makes the diff reviewable), so the pair (generator + drift test)
 * constrains the file, not the hand-authored line ceiling.
 */
const GENERATED_CONTRACT_DATA = /\/contracts\/runtimeContract\.generated\.ts$/;

/** True when `rel` is generated contract data rather than hand-authored source. */
export function isGeneratedContractData(rel) {
  return GENERATED_CONTRACT_DATA.test(rel);
}
/** 6-digit hex literals; design tokens live in index.css `@theme`. */
const HEX_COLOUR = /#[0-9a-fA-F]{6}\b/;
/**
 * Tailwind arbitrary-colour bracket expressions:
 *   text-[#abc], bg-[rgb(...)], border-[hsl(...)] etc.
 * Zero are allowed — use semantic tokens from index.css @theme instead.
 */
const ARBITRARY_COLOUR = /\[#[0-9a-fA-F]|\[rgb[a]?\(|\[hsl[a]?\(/;
/** `any` annotations, but not the words "any" in prose. */
const ANY_ANNOTATION = /:\s*any\b|<any>|\bas\s+any\b/;

/**
 * Inert `@theme` tokens: v3 config names Tailwind v4 accepts silently but emits
 * no utility for. See the full rationale in scripts/check-code-norms.mjs.
 */
const INERT_THEME_NAMESPACES = [
  { prefix: "--font-size-", use: "--text-" },
  { prefix: "--line-height-", use: "--leading-" },
  { prefix: "--letter-spacing-", use: "--tracking-" },
  { prefix: "--box-shadow-", use: "--shadow-" },
  { prefix: "--border-radius-", use: "--radius-" },
];

const isComment = (line) => line.trimStart().startsWith("//") || line.trimStart().startsWith("*");

/** True when `rel` is a .ts/.tsx file the ratchet scans. */
export function isScannedSource(rel) {
  return (
    SOURCE_EXT.test(rel) &&
    !IGNORED.test(`${rel}/`) &&
    SCAN_DIRS.some((dir) => rel.startsWith(`${dir}/`))
  );
}

/** True when `rel` is a CSS file the inert-token check scans. */
export function isScannedCss(rel) {
  return (
    rel.endsWith(".css") &&
    !IGNORED.test(`${rel}/`) &&
    SCAN_DIRS.some((dir) => rel.startsWith(`${dir}/`))
  );
}

/** Violations in one .ts/.tsx file; `any` is enforced in frontend tests, while backend/shared tests stay exempt. */
export function measureSource(rel, content) {
  const lines = content.split("\n");
  const result = { anySites: [], arbitrarySites: [], hasHex: false, lineCount: lines.length };
  const isTestFile = TEST_FILE.test(rel);
  const isExemptTestFile =
    isTestFile && !rel.startsWith("apps/tenant-web/") && !rel.startsWith("apps/platform-web/");
  // Module frontend host facades are the app<->module injection seam: the app
  // binds the concrete hooks at runtime, so those shim signatures stay dynamic.
  // Every other module's host shim sits outside SCAN_DIRS; this mirrors that
  // treatment without lowering coverage of the module's real code (components,
  // hooks and lib stay scanned).
  // App-side host bridges mirror the module host facades: they bind concrete
  // hooks/components into the module's dynamic host contract, so their
  // ComponentType casts are the same reviewed injection seam.
  const isHostFacade =
    /\/frontend\/tenant\/host(?:\.ts|\/)/.test(rel) ||
    /^apps\/(?:tenant-web|platform-web)\/src\/providers\/[A-Za-z]+HostProvider\.tsx$/.test(rel);
  lines.forEach((line, index) => {
    if (isComment(line)) return;
    if (!isExemptTestFile && !isHostFacade && ANY_ANNOTATION.test(line))
      result.anySites.push(`${rel}:${index + 1}`);
    if (!isTestFile && ARBITRARY_COLOUR.test(line))
      result.arbitrarySites.push(`${rel}:${index + 1}`);
  });
  if (!isTestFile) result.hasHex = HEX_COLOUR.test(content);
  return result;
}

/** Inert `@theme` token declarations in one CSS file. */
export function measureCss(rel, content) {
  const sites = [];
  content.split("\n").forEach((line, index) => {
    const declaration = /^\s*(--[a-z0-9-]+)\s*:/.exec(line);
    if (!declaration) return;
    for (const { prefix, use } of INERT_THEME_NAMESPACES) {
      if (declaration[1].startsWith(prefix)) {
        sites.push(
          `${rel}:${index + 1}  ${declaration[1]} declares no utility — use ${use}* instead`,
        );
      }
    }
  });
  return sites;
}
