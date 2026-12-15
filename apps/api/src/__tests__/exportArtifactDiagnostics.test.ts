import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  describeExportArtifactRegistry,
  missingExportArtifactMessage,
} from "../services/exportArtifactDiagnostics.js";

const mockGetObject = vi.fn();
vi.mock("../db/documentStoreObjects.js", () => ({
  getObject: (...args: unknown[]) => mockGetObject(...args),
}));

describe("export artifact diagnostics", () => {
  beforeEach(() => mockGetObject.mockReset());

  it("reports a missing registry document", async () => {
    mockGetObject.mockResolvedValue(null);
    await expect(describeExportArtifactRegistry("u-1")).resolves.toEqual({
      present: false,
      total: 0,
      mine: 0,
    });
  });

  it("counts every user's artifacts and the caller's own", async () => {
    mockGetObject.mockResolvedValue({
      "u-1": { a: { filename: "a.csv" }, b: { filename: "b.csv" } },
      "u-2": { c: { filename: "c.csv" } },
      broken: "not-a-map",
    });
    await expect(describeExportArtifactRegistry("u-1")).resolves.toEqual({
      present: true,
      total: 3,
      mine: 2,
    });
  });

  it("keeps the base text clients retry on and names the failing step", () => {
    expect(missingExportArtifactMessage("job-missing")).toBe(
      "Export file not found or expired (code: job-missing)",
    );
    expect(
      missingExportArtifactMessage("unregistered", { present: false, total: 0, mine: 0 }),
    ).toBe("Export file not found or expired (code: unregistered; no saved-file registry)");
    expect(missingExportArtifactMessage("unregistered", { present: true, total: 4, mine: 1 })).toBe(
      "Export file not found or expired (code: unregistered; saved files: 4, yours: 1)",
    );
  });
});
