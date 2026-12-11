/**
 * Route-scoped subsets of the English tenant dictionary.
 *
 * The tenant app never loads the full 91 KiB module dictionary on a normal boot:
 * `ensureEnglishModulePackForPath` preloads exactly one subset per route, and the
 * `t()` miss fallback (`ensureEnglishPackForKey`) resolves a key that is not in
 * the loaded packs to the smallest subset that can contain it.
 *
 * Both decisions live here, in one table, so they cannot drift apart:
 *
 * - `routeMatch` — what a route preloads.
 * - `keyPrefixes` — which dictionary the miss fallback fetches. Order matters:
 *   packs are tried top to bottom and the chain stops at the first dictionary that
 *   actually defines the key. Several packs carry shared `contacts.*` /
 *   `reports.*` / `messaging.*` picker strings, so a pack that shares a prefix
 *   with another must be listed **smallest first**.
 *
 * Before this table existed, a single missing key on the Home pinned-widget
 * surface pulled the entire `mms-i18n-en-modules` chunk (91.7 KiB brotli /
 * 520 KiB raw) into the dashboard payload — 8% of the production transfer for a
 * handful of strings (`perf/SCORE-MODEL.md` §8).
 *
 * This module is the single source for both decisions. The `load` functions are
 * dynamic imports, so the bundler emits one chunk per pack and only the selected
 * one is ever fetched.
 */

export interface EnglishSubsetPack {
  /** Stable id, also the cache key for the in-flight load promise. */
  id: string;
  /** Named export of the dictionary inside the imported module. */
  exportName: string;
  /** Dynamic import of `@mms/contracts/translations/en-…`. */
  load: () => Promise<unknown>;
  /** Translation-key prefixes this pack is the smallest cover for. */
  keyPrefixes: readonly string[];
  /** Route that preloads this pack (first match wins). */
  routeMatch?: (pathname: string) => boolean;
}

const startsWithAny =
  (...prefixes: string[]) =>
  (pathname: string): boolean =>
    prefixes.some((prefix) => pathname.startsWith(prefix));

export const ENGLISH_SUBSET_PACKS: readonly EnglishSubsetPack[] = [
  {
    id: "dashboard",
    exportName: "APP_TRANSLATIONS_EN_DASHBOARD_MODULES",
    load: () => import("@mms/contracts/translations/en-dashboard-modules"),
    keyPrefixes: ["dashboard.", "reports."],
    routeMatch: (pathname) => pathname === "/" || pathname === "/dashboard",
  },
  {
    id: "contacts",
    exportName: "APP_TRANSLATIONS_EN_CONTACTS_MODULES",
    load: () => import("@mms/contracts/translations/en-contacts-modules"),
    keyPrefixes: ["contacts."],
    routeMatch: startsWithAny("/contacts"),
  },
  {
    id: "attendance",
    exportName: "APP_TRANSLATIONS_EN_ATTENDANCE_MODULES",
    load: () => import("@mms/contracts/translations/en-attendance-modules"),
    keyPrefixes: ["attendance."],
    routeMatch: startsWithAny("/attendance"),
  },
  {
    id: "messaging",
    exportName: "APP_TRANSLATIONS_EN_MESSAGING_MODULES",
    load: () => import("@mms/contracts/translations/en-messaging-modules"),
    keyPrefixes: ["messaging."],
    routeMatch: startsWithAny("/messaging"),
  },
  {
    id: "tasks",
    exportName: "APP_TRANSLATIONS_EN_TASKS_MODULES",
    load: () => import("@mms/contracts/translations/en-tasks-modules"),
    keyPrefixes: ["tasks."],
    routeMatch: startsWithAny("/tasks"),
  },
  {
    id: "workshops",
    exportName: "APP_TRANSLATIONS_EN_WORKSHOPS_MODULES",
    load: () => import("@mms/contracts/translations/en-workshops-modules"),
    keyPrefixes: ["workshops."],
    routeMatch: startsWithAny("/workshops"),
  },
  {
    id: "backup",
    exportName: "APP_TRANSLATIONS_EN_BACKUP_MODULES",
    load: () => import("@mms/contracts/translations/en-backup-modules"),
    keyPrefixes: ["backup."],
    routeMatch: startsWithAny("/settings", "/backup"),
  },
  {
    id: "hasanat",
    exportName: "APP_TRANSLATIONS_EN_HASANAT_MODULES",
    load: () => import("@mms/contracts/translations/en-hasanat-modules"),
    keyPrefixes: ["hasanat."],
    routeMatch: startsWithAny("/hasanat-cards"),
  },
  {
    id: "enrollments",
    exportName: "APP_TRANSLATIONS_EN_ENROLLMENTS_MODULES",
    load: () => import("@mms/contracts/translations/en-enrollments-modules"),
    keyPrefixes: ["enrollments.", "enrollment."],
    routeMatch: startsWithAny("/enrollments"),
  },
  {
    id: "sessions",
    exportName: "APP_TRANSLATIONS_EN_SESSIONS_MODULES",
    load: () => import("@mms/contracts/translations/en-sessions-modules"),
    keyPrefixes: ["sessions."],
    routeMatch: startsWithAny("/sessions"),
  },
  {
    id: "students",
    exportName: "APP_TRANSLATIONS_EN_STUDENTS_MODULES",
    load: () => import("@mms/contracts/translations/en-students-modules"),
    keyPrefixes: ["students."],
    routeMatch: startsWithAny("/students"),
  },
  {
    id: "faculty",
    exportName: "APP_TRANSLATIONS_EN_FACULTY_MODULES",
    load: () => import("@mms/contracts/translations/en-faculty-modules"),
    keyPrefixes: ["faculty."],
    routeMatch: startsWithAny("/faculty"),
  },
  {
    id: "users",
    exportName: "APP_TRANSLATIONS_EN_USERS_MODULES",
    load: () => import("@mms/contracts/translations/en-users-modules"),
    keyPrefixes: ["users."],
    routeMatch: startsWithAny("/users"),
  },
  {
    id: "examinations",
    exportName: "APP_TRANSLATIONS_EN_EXAMINATIONS_MODULES",
    load: () => import("@mms/contracts/translations/en-examinations-modules"),
    keyPrefixes: ["examinations.", "templateEditor."],
    routeMatch: startsWithAny("/examinations"),
  },
  {
    id: "questionBank",
    exportName: "APP_TRANSLATIONS_EN_QUESTIONBANK_MODULES",
    load: () => import("@mms/contracts/translations/en-questionbank-modules"),
    keyPrefixes: ["questionBank."],
    routeMatch: startsWithAny("/question-bank"),
  },
  {
    // Obligations bundles the accounting + reports + template-editor strings, so
    // it is the smaller cover for `accounting.*` misses — keep it before finance.
    id: "obligations",
    exportName: "APP_TRANSLATIONS_EN_OBLIGATIONS_MODULES",
    load: () => import("@mms/contracts/translations/en-obligations-modules"),
    keyPrefixes: ["obligations.", "accounting."],
    routeMatch: startsWithAny("/obligations"),
  },
  {
    id: "finance",
    exportName: "APP_TRANSLATIONS_EN_FINANCE_MODULES",
    load: () => import("@mms/contracts/translations/en-finance-modules"),
    keyPrefixes: ["finance.", "accounting.", "templateEditor."],
    routeMatch: startsWithAny("/accounting", "/finance"),
  },
];

/** Lookup by id; throws for a typo rather than silently loading the wrong pack. */
export function englishSubsetPack(id: string): EnglishSubsetPack {
  const pack = ENGLISH_SUBSET_PACKS.find((candidate) => candidate.id === id);
  if (!pack) throw new Error(`Unknown English subset pack "${id}"`);
  return pack;
}

/** The subset a route preloads, or `undefined` when the route needs no module strings. */
export function englishSubsetPackForPath(pathname: string): EnglishSubsetPack | undefined {
  return ENGLISH_SUBSET_PACKS.find((pack) => pack.routeMatch?.(pathname) ?? false);
}

/**
 * Candidate subsets for a key, in resolution order. Empty when the key's prefix
 * belongs to no subset (the caller then falls back to the full module pack).
 */
export function englishSubsetPacksForKey(key: string): readonly EnglishSubsetPack[] {
  return ENGLISH_SUBSET_PACKS.filter((pack) =>
    pack.keyPrefixes.some((prefix) => key.startsWith(prefix)),
  );
}
