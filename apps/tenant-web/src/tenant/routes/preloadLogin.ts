import { ROUTES } from "@mms/fe-core/config/routes";

let loginPromise: Promise<typeof import("@/tenant/pages/auth/Login")> | null = null;

export function loadLoginPage(): Promise<typeof import("@/tenant/pages/auth/Login")> {
  if (!loginPromise) {
    loginPromise = import("@/tenant/pages/auth/Login");
  }
  return loginPromise;
}

/**
 * Starts loading the Login route chunk early when booting directly on `/login`.
 *
 * It deliberately does NOT preload on `/`: an authenticated visitor landing on
 * the entry path renders the dashboard and never touches the login route, yet a
 * speculative preload there pulled the whole auth form closure (Login,
 * AuthLayout, the email/password fields) into the dashboard's boot graph — bytes
 * the first paint never uses. Unauthenticated visitors on `/` are redirected to
 * `/login`, which loads the chunk through the router's own lazy boundary.
 */
export function preloadLoginOnEntryBoot(): void {
  if (import.meta.env.MODE === "test" || typeof window === "undefined") return;
  const { pathname } = window.location;
  if (pathname === ROUTES.login) {
    void loadLoginPage();
  }
}
