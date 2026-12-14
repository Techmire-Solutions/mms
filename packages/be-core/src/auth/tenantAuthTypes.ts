import type { FastifyReply, FastifyRequest } from "fastify";
import type { GlobalSettings, User, Workspace } from "@mms/contracts";
import type { SpanContext } from "../telemetry/index.js";
import type { SessionClockCheck, SessionClockOutcome, SessionTimeoutPolicy } from "./session.js";

/** Verified JWT claims plus the request-scoped tenant session fields. */
export interface TenantClaims extends User {
  twoFactorVerified?: boolean;
  tokenType?: string;
  jti?: string;
  iat?: number;
  iat_ms?: number;
  exp?: number;
}

/** Minimal request surface the guard reads; Fastify requests satisfy it structurally. */
export interface TenantAuthRequest {
  user?: TenantClaims;
  tenant?: { id: string };
  telemetrySpan?: { context: SpanContext };
}

export interface TenantAuthPipelineSnapshot {
  tenantBlocked: boolean;
  tokenRevoked: boolean;
  userSessionRevoked: boolean;
  globalSettingsCached?: string;
  workspaceCached?: string;
  /** Cached faculty soft-delete flag; `undefined`/`null` means probe the DB. */
  accountDeletedCached?: boolean | null;
}

export interface TenantAuthSessionPorts {
  /** Runs the batched Redis/DB auth pipeline (blocklist, revocation, caches). */
  readAuthPipeline(args: {
    tenant: string;
    jti?: string;
    userId?: string;
    role?: string;
    issuedAtMs?: number;
  }): Promise<TenantAuthPipelineSnapshot>;
  /** True when the error is the fail-closed auth-dependency outage signal. */
  isDependencyUnavailable(error: unknown): boolean;
  /** Authoritative role from the tenant role matrix, or null when removed. */
  resolveAuthoritativeRole(
    tenant: string,
    userId: string,
  ): Promise<{
    role?: string;
    status?: string;
    deletedAt?: unknown;
    mustChangePassword?: boolean;
  } | null>;
  /** Attaches tenant-authored role catalogs for custom/composite roles. */
  attachRoleCatalog?(user: TenantClaims, tenant: string): Promise<void>;
  /** Faculty soft-delete check (account must not retain access). */
  isAccountSoftDeleted(tenant: string, userId: string): Promise<boolean>;
  loadGlobalSettings(tenant: string): Promise<GlobalSettings>;
  sessionPolicyFor(settings: GlobalSettings): SessionTimeoutPolicy;
  enforceSessionClock(check: SessionClockCheck): Promise<SessionClockOutcome>;
  loadWorkspace(tenant: string): Promise<Workspace | null>;
  /** Optional perf/diagnostic stage marker (app request diagnostics). */
  markStage?(request: FastifyRequest, stage: string): void;
  /** Optional unexpected-error hook; defaults to a no-op. */
  onUnexpectedError?(
    request: FastifyRequest,
    error: unknown,
    meta: { tenant: string; userId?: string },
  ): void;
}

export type TenantAuthGuard = (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
