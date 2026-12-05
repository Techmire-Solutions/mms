import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createPlatformContact: vi.fn(),
  updatePlatformContact: vi.fn(),
}));

vi.mock("@mms/mod-contacts/backend/repository", () => ({
  createPlatformContact: mocks.createPlatformContact,
  updatePlatformContact: mocks.updatePlatformContact,
}));

import { syncOnboardedAdminPlatformContact } from "../services/auth/syncOnboardedAdminPlatformContact.js";

describe("syncOnboardedAdminPlatformContact", () => {
  beforeEach(() => {
    mocks.createPlatformContact.mockReset();
    mocks.updatePlatformContact.mockReset();
  });

  it("links and updates an existing platform contact when platformContactId is provided", async () => {
    mocks.updatePlatformContact.mockResolvedValueOnce({ id: "pc-1" });

    await syncOnboardedAdminPlatformContact(
      {
        platformContactId: "pc-1",
        adminName: "Abdullah Khan",
        email: "admin@al-noor.org",
        adminPhone: "+923001234567",
        adminGender: "male",
      },
      "al-noor",
    );

    expect(mocks.updatePlatformContact).toHaveBeenCalledWith("pc-1", {
      name: "Abdullah Khan",
      email: "admin@al-noor.org",
      phone: "+923001234567",
      gender: "male",
      kind: "workspace_admin",
      workspaceId: "al-noor",
    });
    expect(mocks.createPlatformContact).not.toHaveBeenCalled();
  });

  it("creates a workspace_admin platform contact when no platformContactId is supplied", async () => {
    mocks.createPlatformContact.mockResolvedValueOnce({ id: "pc-2" });

    await syncOnboardedAdminPlatformContact(
      {
        adminName: "Fatima Zahra",
        email: "fatima@al-huda.org",
        adminPhone: "  ",
        adminGender: "female",
      },
      "al-huda",
    );

    expect(mocks.updatePlatformContact).not.toHaveBeenCalled();
    expect(mocks.createPlatformContact).toHaveBeenCalledWith({
      name: "Fatima Zahra",
      email: "fatima@al-huda.org",
      phone: null,
      gender: "female",
      kind: "workspace_admin",
      workspaceId: "al-huda",
      tags: [],
    });
  });
});
