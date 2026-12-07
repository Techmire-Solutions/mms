import { hasTranslationKey, mergeLanguagePack, registerLanguagePack } from "@mms/contracts";
import { isEntryPath } from "../config/routes";
import { shouldForcePlatformEnglish } from "./platformThemeConfig";

/**
 * Keys already reported as missing, so a key rendered in a loop warns once
 * rather than on every render.
 */
const reportedMissingKeys = new Set<string>();

/**
 * Dev-only guard against a key that exists in the type union but not in the
 * English pack at runtime — `translateApp` silently falls back to returning the
 * raw key, which ships as literal `students.idCard.title` text in the UI.
 */
export function warnIfKeyMissingAtRuntime(key: string): void {
  if (!import.meta.env.DEV) return;
  if (hasTranslationKey(key)) return;
  if (reportedMissingKeys.has(key)) return;
  reportedMissingKeys.add(key);
  console.warn(
    `[i18n] Missing translation key "${key}" — add it to APP_TRANSLATIONS_EN (packages/contracts/src/appTranslationsEn.ts).`,
  );
}

export interface ResolveUiLanguageOptions {
  isApex: boolean;
  workspaceLoading: boolean;
  workspace: { enabled?: boolean } | null;
  workspaceLookupFailed: boolean;
  pathname: string;
  settingsLanguage: string;
}

export function resolveUiLanguage(options: ResolveUiLanguageOptions): string {
  if (
    shouldForcePlatformEnglish({
      isApex: options.isApex,
      workspaceLoading: options.workspaceLoading,
      workspace: options.workspace,
      workspaceLookupFailed: options.workspaceLookupFailed,
    })
  ) {
    // Platform apex + platform status screens: English/LTR only (mms-settings-i18n §5).
    return "en";
  }
  // Tenant auth entry (login / 2FA / forgot) stays English before workspace language applies.
  if (isEntryPath(options.pathname, { isApex: false })) {
    return "en";
  }
  return options.settingsLanguage;
}

let englishModulesPromise: Promise<void> | null = null;

/**
 * Loads the tenant-module English strings that the entry/login payload leaves out.
 *
 * Entry and auth screens only need the core pack; authenticated shells await this
 * once so module labels are present before their first render. Failures keep the
 * core pack usable and allow a later retry.
 */
export function ensureEnglishModulePack(): Promise<void> {
  englishModulesPromise ??= import("@mms/contracts/translations/en-modules")
    .then(({ APP_TRANSLATIONS_EN_MODULES }) => {
      mergeLanguagePack("en", APP_TRANSLATIONS_EN_MODULES);
    })
    .catch((error) => {
      englishModulesPromise = null;
      throw error;
    });
  return englishModulesPromise;
}

let platformModulesPromise: Promise<void> | null = null;

/**
 * Platform-console variant of {@link ensureEnglishModulePack}: loads only the
 * module prefixes the console actually renders (academic catalog, backup,
 * contacts, dashboard, messaging, onboarding, sessions, users), roughly a third
 * of the tenant pack.
 */
export function ensurePlatformEnglishModulePack(): Promise<void> {
  platformModulesPromise ??= import("@mms/contracts/translations/en-platform-modules")
    .then(({ APP_TRANSLATIONS_EN_PLATFORM_MODULES }) => {
      mergeLanguagePack("en", APP_TRANSLATIONS_EN_PLATFORM_MODULES);
    })
    .catch((error) => {
      platformModulesPromise = null;
      throw error;
    });
  return platformModulesPromise;
}

let dashboardModulesPromise: Promise<void> | null = null;

/**
 * Dashboard-first pack: the landing route needs only `dashboard.*` and
 * `reports.*` (about 10 KB gzip) instead of the full tenant module dictionary.
 * Merged over the cache so a later full-pack load (or an earlier one) is
 * preserved.
 */
export function ensureDashboardEnglishModulePack(): Promise<void> {
  dashboardModulesPromise ??= import("@mms/contracts/translations/en-dashboard-modules")
    .then(({ APP_TRANSLATIONS_EN_DASHBOARD_MODULES }) => {
      mergeLanguagePack("en", APP_TRANSLATIONS_EN_DASHBOARD_MODULES);
    })
    .catch((error) => {
      dashboardModulesPromise = null;
      throw error;
    });
  return dashboardModulesPromise;
}

let financeModulesPromise: Promise<void> | null = null;

/** Finance/accounting routes need only those module strings plus contacts/messaging/pickers. */
export function ensureFinanceEnglishModulePack(): Promise<void> {
  financeModulesPromise ??= import("@mms/contracts/translations/en-finance-modules")
    .then(({ APP_TRANSLATIONS_EN_FINANCE_MODULES }) => {
      mergeLanguagePack("en", APP_TRANSLATIONS_EN_FINANCE_MODULES);
    })
    .catch((error) => {
      financeModulesPromise = null;
      throw error;
    });
  return financeModulesPromise;
}

const simpleRoutePackPromises = new Map<string, Promise<void>>();

function ensureSimpleRoutePack(
  id: string,
  importer: () => Promise<Record<string, unknown>>,
  exportName: string,
): Promise<void> {
  let promise = simpleRoutePackPromises.get(id);
  if (!promise) {
    promise = importer()
      .then((mod) => mergeLanguagePack("en", mod[exportName] as Record<string, string>))
      .catch((error) => {
        simpleRoutePackPromises.delete(id);
        throw error;
      });
    simpleRoutePackPromises.set(id, promise);
  }
  return promise;
}

/**
 * Chooses the smallest dictionary that covers a tenant route. Unknown routes
 * fall back to the full module pack; every loaded subset merges, so later
 * navigation never loses keys.
 */
export function ensureEnglishModulePackForPath(pathname: string): Promise<void> {
  if (pathname === "/" || pathname === "/dashboard") return ensureDashboardEnglishModulePack();
  if (pathname.startsWith("/accounting") || pathname.startsWith("/finance")) {
    return ensureFinanceEnglishModulePack();
  }
  if (pathname.startsWith("/contacts")) {
    return ensureSimpleRoutePack(
      "contacts",
      () => import("@mms/contracts/translations/en-contacts-modules"),
      "APP_TRANSLATIONS_EN_CONTACTS_MODULES",
    );
  }
  if (pathname.startsWith("/attendance")) {
    return ensureSimpleRoutePack(
      "attendance",
      () => import("@mms/contracts/translations/en-attendance-modules"),
      "APP_TRANSLATIONS_EN_ATTENDANCE_MODULES",
    );
  }
  if (pathname.startsWith("/messaging")) {
    return ensureSimpleRoutePack(
      "messaging",
      () => import("@mms/contracts/translations/en-messaging-modules"),
      "APP_TRANSLATIONS_EN_MESSAGING_MODULES",
    );
  }
  if (pathname.startsWith("/students")) {
    return ensureSimpleRoutePack(
      "students",
      () => import("@mms/contracts/translations/en-students-modules"),
      "APP_TRANSLATIONS_EN_STUDENTS_MODULES",
    );
  }
  if (pathname.startsWith("/faculty")) {
    return ensureSimpleRoutePack(
      "faculty",
      () => import("@mms/contracts/translations/en-faculty-modules"),
      "APP_TRANSLATIONS_EN_FACULTY_MODULES",
    );
  }
  if (pathname.startsWith("/sessions")) {
    return ensureSimpleRoutePack(
      "sessions",
      () => import("@mms/contracts/translations/en-sessions-modules"),
      "APP_TRANSLATIONS_EN_SESSIONS_MODULES",
    );
  }
  if (pathname.startsWith("/users")) {
    return ensureSimpleRoutePack(
      "users",
      () => import("@mms/contracts/translations/en-users-modules"),
      "APP_TRANSLATIONS_EN_USERS_MODULES",
    );
  }
  if (pathname.startsWith("/examinations")) {
    return ensureSimpleRoutePack(
      "examinations",
      () => import("@mms/contracts/translations/en-examinations-modules"),
      "APP_TRANSLATIONS_EN_EXAMINATIONS_MODULES",
    );
  }
  if (pathname.startsWith("/question-bank")) {
    return ensureSimpleRoutePack(
      "questionBank",
      () => import("@mms/contracts/translations/en-questionbank-modules"),
      "APP_TRANSLATIONS_EN_QUESTIONBANK_MODULES",
    );
  }
  if (pathname.startsWith("/obligations")) {
    return ensureSimpleRoutePack(
      "obligations",
      () => import("@mms/contracts/translations/en-obligations-modules"),
      "APP_TRANSLATIONS_EN_OBLIGATIONS_MODULES",
    );
  }
  if (pathname.startsWith("/tasks")) {
    return ensureSimpleRoutePack(
      "tasks",
      () => import("@mms/contracts/translations/en-tasks-modules"),
      "APP_TRANSLATIONS_EN_TASKS_MODULES",
    );
  }
  if (pathname.startsWith("/workshops")) {
    return ensureSimpleRoutePack(
      "workshops",
      () => import("@mms/contracts/translations/en-workshops-modules"),
      "APP_TRANSLATIONS_EN_WORKSHOPS_MODULES",
    );
  }
  if (pathname.startsWith("/hasanat-cards")) {
    return ensureSimpleRoutePack(
      "hasanat",
      () => import("@mms/contracts/translations/en-hasanat-modules"),
      "APP_TRANSLATIONS_EN_HASANAT_MODULES",
    );
  }
  if (pathname.startsWith("/enrollments")) {
    return ensureSimpleRoutePack(
      "enrollments",
      () => import("@mms/contracts/translations/en-enrollments-modules"),
      "APP_TRANSLATIONS_EN_ENROLLMENTS_MODULES",
    );
  }
  if (pathname.startsWith("/settings") || pathname.startsWith("/backup")) {
    return ensureSimpleRoutePack(
      "backup",
      () => import("@mms/contracts/translations/en-backup-modules"),
      "APP_TRANSLATIONS_EN_BACKUP_MODULES",
    );
  }
  return ensureEnglishModulePack();
}

export async function fetchLanguagePack(language: string): Promise<void> {
  if (language === "ar") {
    const translationModule = await import("@mms/contracts/translations/ar");
    registerLanguagePack("ar", translationModule.APP_TRANSLATIONS_AR);
  } else if (language === "ur") {
    const translationModule = await import("@mms/contracts/translations/ur");
    registerLanguagePack("ur", translationModule.APP_TRANSLATIONS_UR);
  } else if (language === "fa") {
    // The Persian pack covers every English key (asserted by
    // `appTranslations.test.ts`), so it no longer pulls the 0.64 MB Arabic chunk
    // in just to merge a fallback that never fires. That merge made Persian the
    // heaviest first paint of the four locales (2026-10-31 review, UX-13).
    const faModule = await import("@mms/contracts/translations/fa");
    registerLanguagePack("fa", faModule.APP_TRANSLATIONS_FA);
  }
}
