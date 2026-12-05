import { randomBytes } from "node:crypto";
import type { FastifyReply } from "fastify";
import type { JWT } from "@fastify/jwt";
import {
  TENANT_PASSWORD_OTP_TTL_MINUTES,
  TENANT_OTP_MAX_ATTEMPTS,
  type ActivityLog,
} from "@mms/contracts";
import {
  deleteAuthArtifact,
  deleteRefreshTokensForUser,
  findAuthArtifactByLookupKey,
  putAuthArtifact,
  updateAuthArtifactPayload,
  type AuthArtifactRecord,
} from "./authArtifactService.js";
import { createOtpChallengeService, type OtpChallengePayload } from "./otpChallengeService.js";
import { revokeAllUserSessions } from "@mms/be-core/auth/sessionRevocation";
import { hashPassword } from "./passwordService.js";
import { assertPasswordMeetsPolicy } from "../globalSettingsService.js";
import { activateInvitedTenantUserRow } from "@mms/mod-iam/backend/tenant/repository";
import {
  findUserByLoginEmailAndWorkspace,
  getPublicUserById,
  type StoredUser,
} from "./userService.js";
import { establishSession, type AuthResult } from "./authService.js";
import { broadcastCollection } from "../../lib/livePush.js";
import { usersRepository } from "@mms/mod-iam/backend/tenant/repository";
import { invalidateTenantRbac } from "../rbacService.js";
import { dispatchTenantPasswordOtp, sendTenantWelcomeEmail } from "./tenantPasswordOtpDispatch.js";

export { sendTenantWelcomeEmail };

const OTP_TTL_MS = TENANT_PASSWORD_OTP_TTL_MINUTES * 60 * 1000;
const RESEND_COOLDOWN_MS = 60_000;

export interface TenantPasswordOtpPayload extends OtpChallengePayload {
  userId: string;
  workspaceSubdomain: string;
  email: string;
  createdAt: string;
}

export class TenantPasswordOtpError extends Error {
  readonly statusCode: number;

  constructor(
    readonly code: "invalid_code" | "too_many_attempts" | "not_found",
    message: string,
  ) {
    super(message);
    this.name = "TenantPasswordOtpError";
    this.statusCode = code === "not_found" ? 404 : 400;
  }
}

function otpLookupKey(workspaceSubdomain: string, email: string): string {
  return `tenant-otp:${workspaceSubdomain.trim().toLowerCase()}:${email.trim().toLowerCase()}`;
}

interface TenantPasswordOtpUserContext {
  userId: string;
  workspaceSubdomain: string;
  email: string;
  user: StoredUser;
}

const tenantPasswordOtps = createOtpChallengeService<
  TenantPasswordOtpUserContext,
  TenantPasswordOtpPayload
>({
  kind: "tenant_password_otp",
  ttlMs: OTP_TTL_MS,
  maxAttempts: TENANT_OTP_MAX_ATTEMPTS,
  buildPayload: (ctx, codeHash) => ({
    userId: ctx.userId,
    workspaceSubdomain: ctx.workspaceSubdomain,
    email: ctx.email,
    codeHash,
    attempts: 0,
    createdAt: new Date().toISOString(),
  }),
  persist: (payload) =>
    putAuthArtifact("tenant_password_otp", payload, OTP_TTL_MS, {
      lookupKey: otpLookupKey(payload.workspaceSubdomain, payload.email),
    }),
  loadForVerify: (lookupKey) =>
    findAuthArtifactByLookupKey<TenantPasswordOtpPayload>("tenant_password_otp", lookupKey),
  loadForResend: (lookupKey) =>
    findAuthArtifactByLookupKey<TenantPasswordOtpPayload>("tenant_password_otp", lookupKey),
  // The verify/reset steps do not consume; a failed guess updates the payload
  // in place (TTL unchanged) so the ceiling is shared across both steps.
  rearm: (entry, payload) => updateAuthArtifactPayload(entry.id, payload),
  remove: (entry) => deleteAuthArtifact(entry.id),
});

/**
 * Single attempt-counting path for every OTP check.
 *
 * Both `/forgot-password/verify` and `/forgot-password/reset` must count an
 * invalid code, otherwise the reset route is a lockout bypass (previously only
 * verify incremented `attempts`, so guesses could continue indefinitely through
 * reset). Throws `invalid_code` while attempts remain and `too_many_attempts`
 * once the shared ceiling is reached, deleting the artifact so the code is
 * dead even if a later call re-reads it.
 */
async function verifyOtpWithAttempts(
  entry: AuthArtifactRecord<TenantPasswordOtpPayload>,
  code: string,
): Promise<void> {
  const outcome = await tenantPasswordOtps.verifyEntry(entry, code);
  if (outcome.ok) return;
  if (outcome.reason === "too_many_attempts") {
    throw new TenantPasswordOtpError(
      "too_many_attempts",
      "Too many invalid attempts. Request a new code.",
    );
  }
  throw new TenantPasswordOtpError("invalid_code", "Invalid or expired code");
}

async function recordPasswordSetActivity(tenant: string, userId: string): Promise<void> {
  const log: ActivityLog = {
    id: `log_${randomBytes(8).toString("hex")}`,
    userId,
    action: "update",
    module: "users",
    detail: "Set password and signed in",
    ts: new Date().toISOString(),
    ip: "127.0.0.1",
  };
  await usersRepository.bulkSaveActivityLogs(tenant, [log]);
  await broadcastCollection("user_activity_logs");
}

/**
 * Step 1 — request a one-time code. Used for both a brand-new user's first
 * activation and any existing user's forgot-password; the caller distinguishes
 * only via UI copy. Never reveals whether the email matched an account.
 */
export async function requestTenantPasswordReset(input: {
  email: string;
  workspaceSubdomain: string;
}): Promise<{ accepted: true }> {
  const email = input.email.trim().toLowerCase();
  const lookupKey = otpLookupKey(input.workspaceSubdomain, email);

  const user = await findUserByLoginEmailAndWorkspace(email, input.workspaceSubdomain);
  if (!user) {
    return { accepted: true };
  }

  const existing = await findAuthArtifactByLookupKey<TenantPasswordOtpPayload>(
    "tenant_password_otp",
    lookupKey,
  );
  if (existing) {
    const elapsed = Date.now() - new Date(existing.payload.createdAt).getTime();
    if (elapsed < RESEND_COOLDOWN_MS) {
      return { accepted: true };
    }
    await deleteAuthArtifact(existing.id);
  }

  const created = await tenantPasswordOtps.createChallenge({
    userId: user.id,
    workspaceSubdomain: input.workspaceSubdomain,
    email,
    user,
  });
  await dispatchTenantPasswordOtp(email, user, created.code);

  return { accepted: true };
}

/** Step 2 — verify the code before the UI shows the new-password fields. Does not consume. */
export async function verifyTenantPasswordResetOtp(input: {
  email: string;
  workspaceSubdomain: string;
  code: string;
}): Promise<{ ok: true }> {
  const email = input.email.trim().toLowerCase();
  const lookupKey = otpLookupKey(input.workspaceSubdomain, email);
  const entry = await findAuthArtifactByLookupKey<TenantPasswordOtpPayload>(
    "tenant_password_otp",
    lookupKey,
  );
  if (!entry) {
    throw new TenantPasswordOtpError("invalid_code", "Invalid or expired code");
  }

  await verifyOtpWithAttempts(entry, input.code);

  return { ok: true };
}

/** Step 3 — re-validates the code, consumes it, sets the password, and signs the user in. */
export async function resetTenantPassword(input: {
  email: string;
  workspaceSubdomain: string;
  code: string;
  password: string;
  jwtSigner: JWT;
  reply: FastifyReply;
}): Promise<AuthResult> {
  const email = input.email.trim().toLowerCase();
  const lookupKey = otpLookupKey(input.workspaceSubdomain, email);
  const entry = await findAuthArtifactByLookupKey<TenantPasswordOtpPayload>(
    "tenant_password_otp",
    lookupKey,
  );
  if (!entry) {
    throw new TenantPasswordOtpError("invalid_code", "Invalid or expired code");
  }

  await verifyOtpWithAttempts(entry, input.code);

  // Validate before consuming — a policy-rejected password must not burn the one-shot code.
  await assertPasswordMeetsPolicy(input.password);
  const passwordHash = await hashPassword(input.password);

  // The recovery path must evict every existing session (stolen refresh chains
  // included). Revoke BEFORE the password changes: if revocation cannot be
  // recorded, the credential must stay as it was.
  await revokeAllUserSessions(String(entry.payload.userId));
  await deleteRefreshTokensForUser(String(entry.payload.userId));

  await deleteAuthArtifact(entry.id);

  const activated = await activateInvitedTenantUserRow(
    entry.payload.workspaceSubdomain,
    entry.payload.userId,
    passwordHash,
  );
  if (!activated) {
    throw new TenantPasswordOtpError("not_found", "This account is no longer available");
  }
  await invalidateTenantRbac(entry.payload.workspaceSubdomain);

  const user = await getPublicUserById(entry.payload.userId);
  if (
    !user ||
    user.workspaceSubdomain.trim().toLowerCase() !==
      entry.payload.workspaceSubdomain.trim().toLowerCase()
  ) {
    throw new TenantPasswordOtpError("not_found", "This account is no longer available");
  }

  await recordPasswordSetActivity(entry.payload.workspaceSubdomain, entry.payload.userId);
  await broadcastCollection("users");

  return establishSession(user, input.jwtSigner, input.reply, true);
}
