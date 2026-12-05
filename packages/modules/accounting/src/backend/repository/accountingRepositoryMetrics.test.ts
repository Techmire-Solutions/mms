import { describe, it, expect } from "vitest";
import { shiftCalendarDay } from "./accountingRepositoryMetrics.js";

describe("shiftCalendarDay", () => {
  it("subtracts days within a month", () => {
    expect(shiftCalendarDay("2026-08-31", -30)).toBe("2026-08-01");
  });

  it("crosses a month boundary", () => {
    expect(shiftCalendarDay("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("crosses a year boundary on a leap year", () => {
    expect(shiftCalendarDay("2024-01-01", -1)).toBe("2023-12-31");
  });

  it("adds days across a month boundary", () => {
    expect(shiftCalendarDay("2026-08-31", 1)).toBe("2026-09-01");
  });

  it("returns the same day for a zero delta", () => {
    expect(shiftCalendarDay("2026-11-29", 0)).toBe("2026-11-29");
  });
});
