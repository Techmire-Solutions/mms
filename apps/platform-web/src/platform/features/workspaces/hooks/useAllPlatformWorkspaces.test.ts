import { describe, expect, it } from "vitest";
import { workspaceReportPageCount } from "./useAllPlatformWorkspaces";

describe("workspaceReportPageCount", () => {
  it("covers every workspace page instead of stopping at the first 100", () => {
    expect(workspaceReportPageCount(0)).toBe(1);
    expect(workspaceReportPageCount(100)).toBe(1);
    expect(workspaceReportPageCount(101)).toBe(2);
    expect(workspaceReportPageCount(205)).toBe(3);
  });

  it("never returns fewer than one page for invalid totals", () => {
    expect(workspaceReportPageCount(Number.NaN)).toBe(1);
    expect(workspaceReportPageCount(-5)).toBe(1);
  });
});
