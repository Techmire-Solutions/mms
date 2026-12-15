import { describe, expect, it } from "vitest";
import { mergeCustomUserExportColumns, type UserExportColumn } from "../auth/usersExportUtils.js";
import {
  usersTransferSchema,
  type UserTransferEntity,
} from "../dataTransfer/schemas/usersTransferSchema.js";

describe("users transfer export", () => {
  const sampleUser: UserTransferEntity = {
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
    failedLoginAttempts: 0,
    emailVerifiedAt: "2026-01-15T10:05:00Z",
  };

  it("exposes the identity, role, security, and activity projection", () => {
    const ids = usersTransferSchema.exportColumns.map((column) => column.id);
    expect(ids).toContain("name");
    expect(ids).toContain("email");
    expect(ids).toContain("loginEmail");
    expect(ids).toContain("role");
    expect(ids).toContain("roleSource");
    expect(ids).toContain("status");
    expect(ids).toContain("phone");
    expect(ids).toContain("twoFactorEnabled");
    expect(ids).toContain("mustChangePassword");
    expect(ids).toContain("lastLogin");
    expect(ids).toContain("failedLoginAttempts");
    expect(ids).toContain("emailVerifiedAt");
    expect(ids).not.toContain("activeSessions");
    expect(ids).not.toContain("createdDate");
    expect(ids).not.toContain("createdAt");
    expect(ids).not.toContain("updatedAt");
  });

  it("extracts security flags and activity values from the entity", () => {
    expect(usersTransferSchema.extractCell(sampleUser, "loginEmail")).toBe(
      "zainab.auth@madrasa.org",
    );
    expect(usersTransferSchema.extractCell(sampleUser, "roleSource")).toBe("manual");
    expect(usersTransferSchema.extractCell(sampleUser, "twoFactorEnabled")).toBe("Yes");
    expect(usersTransferSchema.extractCell(sampleUser, "mustChangePassword")).toBe("No");
    expect(usersTransferSchema.extractCell(sampleUser, "failedLoginAttempts")).toBe("0");
  });

  it("merges tenant custom columns into the picker list", () => {
    const columns: UserExportColumn[] = [{ id: "name", label: "Name" }];
    const merged = mergeCustomUserExportColumns(columns, [
      { id: "customDepartment", label: "Department" },
    ]);
    expect(merged.some((column) => column.id === "customDepartment")).toBe(true);
  });
});
