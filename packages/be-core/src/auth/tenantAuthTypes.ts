import type { User } from "@mms/contracts";
import type { SpanContext } from "../telemetry/index.js";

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
