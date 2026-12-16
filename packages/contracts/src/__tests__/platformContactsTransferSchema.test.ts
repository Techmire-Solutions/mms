import { describe, expect, it } from "vitest";
import { platformContactsTransferSchema } from "../contacts/platformContactsTransferSchema.js";
import type { PlatformContactDto } from "../schemas/platformContacts.dto.js";

const contact: PlatformContactDto = {
  id: "platform-contact-1",
  name: "Jane Doe",
  email: "jane@example.com",
  phone: "+15550001111",
  kind: "external",
  workspaceId: "workspace-1",
  tags: [{ id: "tag-1", label: "VIP" }],
  notes: "Existing relationship",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  deletedAt: null,
};

describe("platformContactsTransferSchema", () => {
  it("derives the template from the importable fields only", () => {
    const template = platformContactsTransferSchema.generateTemplate();
    expect(template.split("\n")[0]).toBe('"Name","Email","Phone","Kind","Workspace","Notes"');
    expect(template).not.toContain("Contact ID");
    expect(template).not.toContain("Tags");
  });

  it("exports canonical headers and round-trips the shared columns", () => {
    const csv = platformContactsTransferSchema.toExportCsv([contact]);

    expect(csv.split("\n")[0]).toBe(
      '"Contact ID","Name","Email","Phone","Kind","Workspace","Tags","Notes"',
    );

    const parsed = platformContactsTransferSchema.fromImportCsv(csv);
    expect(parsed.missingHeaders).toEqual([]);
    expect(parsed.rows[0]).toMatchObject({
      name: "Jane Doe",
      email: "jane@example.com",
      phone: "+15550001111",
      kind: "external",
      workspaceId: "workspace-1",
      notes: "Existing relationship",
    });
  });
});
