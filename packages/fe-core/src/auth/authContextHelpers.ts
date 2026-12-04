import type { AuthError } from "./authErrors";
import type { IndustryType, TenantLoginResponse, User, Workspace } from "@mms/contracts";
import { getCurrentSubdomain, isCurrentHostApex } from "../config/tenantConfig";
import { reportClientError } from "../reporting/clientErrorReporting";
import { contactsOutboxStorageKeys } from "./contactsOutboxKeys";
import { backgroundJobStorageKey } from "../backgroundJobs/storageKeys";

export class AuthFailureError extends Error {
  constructor(readonly authError: AuthError) {
    super(authError.message);
    this.name = "AuthFailureError";
  }
}

export function clearUserScopedCachesOnLogout(userId: string, prefix: string): void {
  try {
    localStorage.removeItem(`${prefix}messages`);
    localStorage.removeItem(`${prefix}whatsappTemplates_u:${userId}`);
    // The contacts offline outbox holds full contact payloads (phones, CNIC,
    // bank details) — a signed-out device must not replay it into the next
    // user's session.
    const contactsKeys = contactsOutboxStorageKeys(prefix, userId);
    localStorage.removeItem(contactsKeys.outbox);
    localStorage.removeItem(contactsKeys.conflicts);
    // Local background-job mirror is per account — a signed-out device must not
    // render (or replay) the previous user's jobs.
    localStorage.removeItem(backgroundJobStorageKey(prefix, userId));
    // Dashboard notification dismissals are per user and per tab — do not hand
    // them to the next account signed in on this device.
    sessionStorage.removeItem(`${prefix}mms_dashboard_dismissed_notifs_u:${userId}`);
  } catch (cacheClearError) {
    reportClientError(cacheClearError, { context: "auth.clearUserScopedCaches" });
  }
}

/**
 * Reads the user id out of a raw `mms_user` payload — used with
 * `StorageEvent.oldValue` when another tab signs out, so the sign-out can
 * clear caches scoped to the *previous* user instead of the next one.
 */
export function readUserIdFromStoredAuth(raw: string | null): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
    const id = (parsed as { id?: unknown }).id;
    return typeof id === "string" && id.length > 0 ? id : undefined;
  } catch {
    return undefined;
  }
}

export interface OnboardResult {
  user: User;
  workspace: Workspace;
  /** Email-activation mode: whether the activation link was dispatched. */
  inviteEmailSent?: boolean;
  inviteEmailError?: string;
}

export interface OnboardPayload {
  madrasaName: string;
  tagline: string;
  adminName: string;
  email: string;
  password?: string;
  /** Platform operator password step-up. */
  currentPassword: string;
  subdomain: string;
  country?: string;
  primaryColor?: string;
  secondaryColor?: string;
  logoUrl?: string;
  adminPhone?: string;
  /** Optional Platform Contact ID linked to the super admin. */
  platformContactId?: string;
  /** Gender collected by the wizard; stored on the tenant's linked first contact. */
  adminGender: "male" | "female";
  /** How the super admin receives their first credential. */
  adminPasswordMode: "email" | "temporary";
  website?: string;
  footerText?: string;
  city?: string;
  region?: string;
  modules?: string[];
  industryType?: IndustryType;
}

export interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoadingAuth: boolean;
  isLoadingPublicSettings: boolean;
  authError: AuthError | null;
  appPublicSettings: unknown | null;
  authChecked: boolean;
  login: (email: string, password: string) => Promise<TenantLoginResponse>;
  verify2FA: (code: string) => Promise<{ user: User }>;
  resend2FA: (challengeId?: string) => Promise<boolean>;
  logout: (shouldRedirect?: boolean, options?: { skipServerLogout?: boolean }) => void;
  /** Sliding-extension: posts to the session extend endpoint so inactivity is reset. */
  extendSession: () => Promise<void>;
  /** True while an extend request is in flight. */
  isExtendingSession: boolean;
  navigateToLogin: () => void;
  checkUserAuth: (signal?: AbortSignal) => Promise<void>;
  checkAppState: (signal?: AbortSignal) => Promise<void>;
  onboard: (onboardingPayload: OnboardPayload) => Promise<OnboardResult>;
  exchangeHandoff: (code: string) => Promise<void>;
  /** Step 1 — request a one-time code (forgot-password or first-time activation). */
  requestPasswordOtp: (email: string) => Promise<void>;
  /** Step 2 — verify the code before showing the new-password fields. */
  verifyPasswordOtp: (email: string, code: string) => Promise<void>;
  /** Step 3 — set the password with the verified code, and sign the user in. */
  resetPasswordWithOtp: (email: string, code: string, password: string) => Promise<void>;
}

export type LoginApiResponse = TenantLoginResponse;

export const AUTH_USER_STORAGE_KEY = "mms_user";

export function buildConnectionAuthError(error: unknown): AuthError {
  const message =
    error instanceof Error ? error.message : "Failed to connect to authentication server";
  return { type: "connection_error", message };
}

export function getPersistedAuthUser(): User | null {
  try {
    const raw = typeof window !== "undefined" ? localStorage.getItem(AUTH_USER_STORAGE_KEY) : null;
    if (!raw) return null;
    const user = JSON.parse(raw) as User;
    if (!user || typeof user !== "object" || typeof user.id !== "string" || !user.id) {
      return null;
    }

    if (isCurrentHostApex()) {
      return null;
    }

    const currentSubdomain = getCurrentSubdomain();
    if (
      currentSubdomain &&
      user.workspaceSubdomain &&
      user.workspaceSubdomain.toLowerCase() !== currentSubdomain.toLowerCase()
    ) {
      clearPersistedAuthUser();
      return null;
    }

    return user;
  } catch {
    return null;
  }
}

export function persistAuthUser(authUser: User): void {
  localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(authUser));
}

export function clearPersistedAuthUser(): void {
  localStorage.removeItem(AUTH_USER_STORAGE_KEY);
  clearSessionIndicator();
}

/**
 * Fast client-side probe for an active session indicator cookie (`csrf_token`).
 * Since `mms_access` is HttpOnly, `csrf_token` (non-HttpOnly companion cookie set on
 * login/refresh and cleared on logout) tells the client whether an active session cookie might exist.
 */
export function hasSessionIndicator(): boolean {
  if (typeof document === "undefined") return false;
  return /(?:^|;\s*)csrf_token=/.test(document.cookie);
}

export function clearSessionIndicator(): void {
  if (typeof document !== "undefined") {
    document.cookie = "csrf_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT";
  }
}
