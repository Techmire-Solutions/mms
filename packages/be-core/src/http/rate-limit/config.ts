import type { FastifyRequest } from "fastify";
import { ACCESS_COOKIE } from "./cookies.js";
import { PLATFORM_ACCESS_COOKIE } from "./cookies.js";
import { getRequestTenant } from "../index.js";

interface RateLimitErrorContext {
  statusCode: number;
}

const RATE_LIMIT_MESSAGE = "Too many requests. Please try again later.";

function buildRateLimitError(message: string, context: RateLimitErrorContext) {
  return {
    statusCode: context.statusCode,
    code: "rate_limit_exceeded",
    type: "rate_limit_exceeded",
    message,
  };
}

/** Session cookies that prove the caller is an authenticated tenant/platform user. */
const SESSION_COOKIE_PATTERN = new RegExp(
  `(?:^|;\\s*)(?:${ACCESS_COOKIE}|${PLATFORM_ACCESS_COOKIE})=`,
);

function hasTenantSessionCookie(request: FastifyRequest): boolean {
  const header = request.headers.cookie;
  return typeof header === "string" && SESSION_COOKIE_PATTERN.test(header);
}

/**
 * Derives the rate-limit bucket key.
 *
 * Unauthenticated traffic is keyed on the client IP alone. The tenant comes from
 * the request's AsyncLocalStorage context, which is bound from the Host header —
 * still client-controlled, even if it is no longer trusted for identity. Keying
 * pre-auth buckets on it let an attacker mint a fresh login/registration bucket
 * per request just by rotating `Host: tNNNN.<appDomain>`.
 *
 * Authenticated requests (a tenant/platform session cookie is present) keep the
 * tenant dimension so one workspace cannot starve another behind a shared NAT.
 * Bearer-only clients have no cookie and fall back to IP-only, which is stricter.
 */
export function generateCompositeRateLimitKey(request: FastifyRequest): string {
  const clientIp = request.ip || request.socket?.remoteAddress || "127.0.0.1";
  if (!hasTenantSessionCookie(request)) return clientIp;
  const tenant = getRequestTenant()?.trim().toLowerCase();
  return tenant ? `${tenant}:${clientIp}` : clientIp;
}

/**
 * Standard 429 payload. Exported so {@link createStrictRateLimitGuard} can
 * produce a byte-identical response to the plugin's own errorResponseBuilder.
 */
export function buildRateLimitExceededBody(): {
  statusCode: number;
  code: string;
  type: string;
  message: string;
} {
  return buildRateLimitError(RATE_LIMIT_MESSAGE, { statusCode: 429 });
}

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

function isTest(): boolean {
  return process.env.NODE_ENV === "test" || process.env.VITEST === "true";
}

/**
 * Baseline limit applied to every route.
 *
 * Previously the limiter was registered with `global: false` and only ~9 of 110
 * route files opted in, so list/report/CRUD endpoints were unthrottled — one
 * authenticated tenant could hammer expensive report queries freely. A global
 * default now covers those, while the tighter per-route limits (auth, messaging,
 * exports) still override it.
 *
 * The test environment keeps a deliberately high ceiling so integration suites
 * that burst requests are not throttled; `RATE_LIMIT_GLOBAL_MAX` overrides in
 * any environment.
 */
export const GLOBAL_RATE_LIMIT_MAX =
  Number.parseInt(process.env.RATE_LIMIT_GLOBAL_MAX ?? "", 10) ||
  (isTest() ? 100_000 : isProduction() ? 300 : 10_000);

export const GLOBAL_RATE_LIMIT = {
  max: GLOBAL_RATE_LIMIT_MAX,
  timeWindow: "1 minute" as const,
  keyGenerator: (request: FastifyRequest) => generateCompositeRateLimitKey(request),
  errorResponseBuilder: (_request: unknown, context: RateLimitErrorContext) =>
    buildRateLimitError(RATE_LIMIT_MESSAGE, context),
};

export const AUTH_RATE_LIMIT = {
  max: isProduction() ? 10 : 1000,
  timeWindow: "1 minute" as const,
  keyGenerator: (request: FastifyRequest) => generateCompositeRateLimitKey(request),
  errorResponseBuilder: (_request: unknown, context: RateLimitErrorContext) =>
    buildRateLimitError(RATE_LIMIT_MESSAGE, context),
};

/** Reads a per-bucket override so a suite/deployment can tune one limit. */
function limitFromEnv(envName: string, productionMax: number, nonProductionMax = 10_000): number {
  const parsed = Number.parseInt(process.env[envName] ?? "", 10);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  if (isProduction()) return productionMax;
  return isTest() ? 1000 : nonProductionMax;
}

/**
 * Tenant module writes (staff onboarding, bulk edits, CSV import).
 *
 * `AUTH_RATE_LIMIT` is for credential endpoints; reusing its 10/min ceiling here
 * throttled ordinary workspace administration. This bucket is sized for a real
 * batch while still bounding abuse.
 */
export const WRITE_RATE_LIMIT = {
  max: limitFromEnv("RATE_LIMIT_WRITE_MAX", 120),
  timeWindow: "1 minute" as const,
  keyGenerator: (request: FastifyRequest) => generateCompositeRateLimitKey(request),
  errorResponseBuilder: (_request: unknown, context: RateLimitErrorContext) =>
    buildRateLimitError(RATE_LIMIT_MESSAGE, context),
};

/**
 * Destructive/administrative routes: soft delete, restore, email verification.
 * Tighter than {@link WRITE_RATE_LIMIT} because a burst here is far more damaging.
 */
export const DESTRUCTIVE_RATE_LIMIT = {
  max: limitFromEnv("RATE_LIMIT_DESTRUCTIVE_MAX", 20),
  timeWindow: "1 minute" as const,
  keyGenerator: (request: FastifyRequest) => generateCompositeRateLimitKey(request),
  errorResponseBuilder: (_request: unknown, context: RateLimitErrorContext) =>
    buildRateLimitError(RATE_LIMIT_MESSAGE, context),
};

/**
 * Admin-issued credential operations (temporary passwords, invite re-sends).
 *
 * Deliberately NOT the {@link AUTH_RATE_LIMIT} bucket: that one protects
 * credential *guessing* endpoints, and reusing its 10/min ceiling throttled
 * ordinary onboarding. The expensive part (password hashing, session revocation)
 * still runs, so the ceiling stays far below the write bucket.
 */
export const ADMIN_CREDENTIAL_RATE_LIMIT = {
  max: limitFromEnv("RATE_LIMIT_ADMIN_CREDENTIAL_MAX", 30),
  timeWindow: "1 minute" as const,
  keyGenerator: (request: FastifyRequest) => generateCompositeRateLimitKey(request),
  errorResponseBuilder: (_request: unknown, context: RateLimitErrorContext) =>
    buildRateLimitError(RATE_LIMIT_MESSAGE, context),
};

/**
 * Heavy artifact/setup work: CSV export enqueue, CSV import enqueue, setup saves.
 * Each request starts background work or writes workspace-wide configuration,
 * so it is throttled well below the plain write bucket.
 */
export const ARTIFACT_RATE_LIMIT = {
  max: limitFromEnv("RATE_LIMIT_ARTIFACT_MAX", 20),
  timeWindow: "1 minute" as const,
  keyGenerator: (request: FastifyRequest) => generateCompositeRateLimitKey(request),
  errorResponseBuilder: (_request: unknown, context: RateLimitErrorContext) =>
    buildRateLimitError(RATE_LIMIT_MESSAGE, context),
};

/** Public registration submissions: per IP + workspace (anti-spam, no auth on this path). */
export const PUBLIC_REGISTRATION_RATE_LIMIT = {
  max: isProduction() ? 5 : 1000,
  timeWindow: "10 minutes" as const,
  keyGenerator: (request: FastifyRequest) => generateCompositeRateLimitKey(request),
  errorResponseBuilder: (_request: unknown, context: RateLimitErrorContext) =>
    buildRateLimitError(RATE_LIMIT_MESSAGE, context),
};

/** Rate limit for messaging write paths (dispatch log POSTs and export enqueue). */
export const MESSAGING_LOG_RATE_LIMIT = {
  max: isProduction() ? 30 : 1000,
  timeWindow: "1 minute" as const,
  keyGenerator: (request: FastifyRequest) => generateCompositeRateLimitKey(request),
  errorResponseBuilder: (_request: unknown, context: RateLimitErrorContext) =>
    buildRateLimitError("Too many message log requests. Please try again later.", context),
};
