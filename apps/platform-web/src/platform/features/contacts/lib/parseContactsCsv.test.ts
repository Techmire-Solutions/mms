import { describe, expect, it } from "vitest";
import { parseContactsCsv } from "@/platform/features/contacts/lib/parseContactsCsv";

describe("parseContactsCsv", () => {
  it("parses valid rows with default kind", () => {
    const csv = "name,email,phone,kind\nJane Doe,jane@example.com,+15550001111,\n";
    const { rows, errors } = parseContactsCsv(csv);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      {
        name: "Jane Doe",
        email: "jane@example.com",
        phone: "+15550001111",
        kind: "external",
        workspaceId: null,
        tags: [],
        notes: null,
      },
    ]);
  });

  it("reports missing-name rows and unknown kinds", () => {
    const csv = "name,email,phone,kind\n,someone@example.com,+1,bogus\n";
    const { rows, errors } = parseContactsCsv(csv);
    expect(rows).toEqual([]);
    expect(errors).toEqual([{ row: 2, error: "Missing required field: Name" }]);
  });

  it("reports a missing name header", () => {
    const { rows, errors } = parseContactsCsv("email,phone\nx@y.com,+1\n");
    expect(rows).toEqual([]);
    expect(errors).toEqual([{ row: 1, error: "Missing required 'name' header" }]);
  });

  it("imports the shared workspace and notes columns", () => {
    const csv =
      "Name,Email,Phone,Kind,Workspace,Notes\nJane Doe,jane@example.com,+15550001111,external,w1,Existing relationship\n";
    const { rows, errors } = parseContactsCsv(csv);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      {
        name: "Jane Doe",
        email: "jane@example.com",
        phone: "+15550001111",
        kind: "external",
        workspaceId: "w1",
        tags: [],
        notes: "Existing relationship",
      },
    ]);
  });

  it("rejects an unknown kind on an otherwise valid row", () => {
    const csv = "name,kind\nJane Doe,bogus\n";
    const { rows, errors } = parseContactsCsv(csv);
    expect(rows).toEqual([]);
    expect(errors).toEqual([{ row: 2, error: "Unknown kind 'bogus'" }]);
  });
});
