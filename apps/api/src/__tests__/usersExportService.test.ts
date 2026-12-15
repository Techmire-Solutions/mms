import { describe, expect, it, vi } from "vitest";
import { resolveTransferColumns } from "@mms/contracts";

const mocks = vi.hoisted(() => ({
  loadUsersPage: vi.fn(),
  loadUsersByIds: vi.fn(),
}));

vi.mock("../services/usersService.js", () => ({
  loadUsersPage: (...args: unknown[]) => mocks.loadUsersPage(...args),
  loadUsersByIds: (...args: unknown[]) => mocks.loadUsersByIds(...args),
}));

import { buildUsersCsvExport } from "../services/usersExportService.js";

const user = {
  id: "user-1",
  name: "Zainab Fatima",
  email: "zainab@madrasa.org",
  loginEmail: "zainab.auth@madrasa.org",
  role: "teacher",
  roleSource: "manual",
  status: "active",
  phone: "+923001234567",
  twoFactorEnabled: true,
  mustChangePassword: false,
  lastLogin: "2026-03-01T08:30:00Z",
  createdDate: "2026-01-15T10:00:00Z",
  failedLoginAttempts: 0,
  emailVerifiedAt: "2026-01-15T10:05:00Z",
};

describe("users CSV export", () => {
  it("has the shared column resolver available", () => {
    expect(typeof resolveTransferColumns).toBe("function");
  });

  it("uses the manifest header and ignores a client-supplied label", async () => {
    mocks.loadUsersPage.mockResolvedValue({ users: [user], hasMore: false });

    const result = await buildUsersCsvExport(
      {},
      { viewerRole: "admin", columns: [{ id: "name", label: "Injected Header" }] },
    );

    expect(result.csv).toContain("Full Name");
    expect(result.csv).not.toContain("Injected Header");
  });

  it("exports security and activity columns from the same projection", async () => {
    mocks.loadUsersPage.mockResolvedValue({ users: [user], hasMore: false });

    const result = await buildUsersCsvExport(
      {},
      {
        viewerRole: "admin",
        columns: [
          { id: "loginEmail", label: "Login Email" },
          { id: "mustChangePassword", label: "Must Change Password" },
          { id: "failedLoginAttempts", label: "Failed Login Attempts" },
        ],
      },
    );

    expect(result.csv).toContain("zainab.auth@madrasa.org");
    expect(result.csv).toContain("No");
    expect(result.csv).toContain("0");
  });
});
