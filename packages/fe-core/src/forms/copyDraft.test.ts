import { describe, expect, it } from "vitest";
import { createCopyDraft } from "./copyDraft";

describe("createCopyDraft", () => {
  it("strips universal system/audit keys and module-specific identity keys", () => {
    const source = {
      id: "stu-1",
      grNumber: "GR-2026-001",
      contactId: "c-1",
      status: "graduated",
      notes: "Top student",
      version: 4,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-02-01T00:00:00Z",
      deleted_at: null,
    };

    const draft = createCopyDraft(source, {
      omitKeys: ["grNumber", "contactId"],
      overrides: { status: "active" },
    });

    expect(draft).toEqual({
      status: "active",
      notes: "Top student",
    });
    expect("id" in draft).toBe(false);
    expect("grNumber" in draft).toBe(false);
    expect("contactId" in draft).toBe(false);
    expect("version" in draft).toBe(false);
    expect("createdAt" in draft).toBe(false);
  });
});
