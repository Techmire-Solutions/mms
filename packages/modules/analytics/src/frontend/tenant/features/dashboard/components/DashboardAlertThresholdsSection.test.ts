import { describe, expect, it } from "vitest";
import { validateThresholdCommit } from "./DashboardAlertThresholdsSection";

describe("validateThresholdCommit", () => {
  it("accepts a valid low threshold above the urgent line", () => {
    expect(validateThresholdCommit("low", 80, 75, 55)).toEqual({ ok: true });
  });

  it("rejects out-of-range values", () => {
    expect(validateThresholdCommit("low", 0, 75, 55)).toEqual({ ok: false, error: "range" });
    expect(validateThresholdCommit("low", 101, 75, 55)).toEqual({ ok: false, error: "range" });
  });

  it("rejects the low line when it falls below or equals the urgent line", () => {
    expect(validateThresholdCommit("low", 55, 75, 55)).toEqual({ ok: false, error: "order" });
    expect(validateThresholdCommit("low", 40, 75, 55)).toEqual({ ok: false, error: "order" });
  });

  it("rejects the urgent line when it reaches or exceeds the low line", () => {
    expect(validateThresholdCommit("urgent", 75, 75, 55)).toEqual({ ok: false, error: "order" });
    expect(validateThresholdCommit("urgent", 90, 75, 55)).toEqual({ ok: false, error: "order" });
  });

  it("accepts a valid urgent threshold below the low line", () => {
    expect(validateThresholdCommit("urgent", 60, 75, 55)).toEqual({ ok: true });
  });
});
