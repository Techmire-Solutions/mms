import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Service-level pin for the 2026-12-09 activation bug: the code-request step must
 * dispatch the 6-digit code for an invited (`inactive`) account, and must stay
 * silent for suspended/deleted ones (non-enumerating response either way).
 *
 * The lookup itself is pinned by `invitedUserActivationLookup.test.ts`; this file
 * proves the request service wires that lookup to the dispatcher.
 */
const mocks = vi.hoisted(() => ({
  findPasswordResetAccount: vi.fn(),
  getPublicUserById: vi.fn(),
  dispatchTenantPasswordOtp: vi.fn(),
  findAuthArtifactByLookupKey: vi.fn(),
  deleteAuthArtifact: vi.fn(),
  putAuthArtifact: vi.fn(),
  updateAuthArtifactPayload: vi.fn(),
  createChallenge: vi.fn(),
}));

vi.mock("../services/auth/userService.js", () => ({
  findPasswordResetAccount: mocks.findPasswordResetAccount,
  getPublicUserById: mocks.getPublicUserById,
}));

vi.mock("../services/auth/tenantPasswordOtpDispatch.js", () => ({
  dispatchTenantPasswordOtp: mocks.dispatchTenantPasswordOtp,
  sendTenantWelcomeEmail: vi.fn(),
}));

vi.mock("../services/auth/authArtifactService.js", () => ({
  findAuthArtifactByLookupKey: mocks.findAuthArtifactByLookupKey,
  deleteAuthArtifact: mocks.deleteAuthArtifact,
  putAuthArtifact: mocks.putAuthArtifact,
  updateAuthArtifactPayload: mocks.updateAuthArtifactPayload,
  deleteRefreshTokensForUser: vi.fn(),
  authArtifactUserScopeKey: vi.fn(),
}));

vi.mock("../services/auth/otpChallengeService.js", () => ({
  createOtpChallengeService: () => ({
    createChallenge: mocks.createChallenge,
    verifyEntry: vi.fn(),
  }),
}));

vi.mock("@mms/be-core/auth/sessionRevocation", () => ({
  revokeAllUserSessions: vi.fn(),
}));

vi.mock("../services/auth/passwordService.js", () => ({
  hashPassword: vi.fn(),
}));

vi.mock("../globalSettingsService.js", () => ({
  assertPasswordMeetsPolicy: vi.fn(),
}));

vi.mock("@mms/mod-iam/backend/tenant/repository", () => ({
  activateInvitedTenantUserRow: vi.fn(),
  usersRepository: {},
}));

vi.mock("../services/auth/authService.js", () => ({
  establishSession: vi.fn(),
}));

vi.mock("../../lib/livePush.js", () => ({
  broadcastCollection: vi.fn(),
}));

vi.mock("@mms/mod-iam/backend/tenant/use-cases", () => ({
  recordUserActivityLog: vi.fn(),
}));

vi.mock("../rbacService.js", () => ({
  invalidateTenantRbac: vi.fn(),
}));

import { requestTenantPasswordReset } from "../services/auth/tenantPasswordOtpService.js";

const invitedUser = {
  id: "u-invited",
  email: "invited@mms.local",
  loginEmail: "invited@mms.local",
  name: "Invited User",
  role: "teacher",
  workspaceSubdomain: "demo",
  passwordHash: "placeholder",
  createdAt: "2026-12-09T00:00:00.000Z",
};

describe("requestTenantPasswordReset dispatch", () => {
  beforeEach(() => {
    mocks.findPasswordResetAccount.mockReset();
    mocks.dispatchTenantPasswordOtp.mockReset();
    mocks.findAuthArtifactByLookupKey.mockReset().mockResolvedValue(null);
    mocks.createChallenge.mockReset().mockResolvedValue({ code: "654321" });
  });

  it("dispatches the 6-digit code for an invited (inactive) account", async () => {
    mocks.findPasswordResetAccount.mockResolvedValue(invitedUser);

    await expect(
      requestTenantPasswordReset({ email: "invited@mms.local", workspaceSubdomain: "demo" }),
    ).resolves.toEqual({ accepted: true });

    expect(mocks.findPasswordResetAccount).toHaveBeenCalledWith("invited@mms.local", "demo");
    expect(mocks.dispatchTenantPasswordOtp).toHaveBeenCalledWith(
      "invited@mms.local",
      invitedUser,
      "654321",
    );
  });

  it("accepts without dispatching when the account is unreachable (suspended/deleted)", async () => {
    mocks.findPasswordResetAccount.mockResolvedValue(undefined);

    await expect(
      requestTenantPasswordReset({ email: "blocked@mms.local", workspaceSubdomain: "demo" }),
    ).resolves.toEqual({ accepted: true });

    expect(mocks.dispatchTenantPasswordOtp).not.toHaveBeenCalled();
  });
});
