import { describe, expect, it } from "vitest";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import { computeGrowthRate } from "./kpiGrowthRate";
import { computeDerivedKpiMetrics } from "./kpiSummaryDerivedMetrics";

const t = ((key: string, params?: Record<string, unknown>) =>
  params ? `${key}:${JSON.stringify(params)}` : key) as TranslationFunction;

describe("computeGrowthRate", () => {
  it("reports a percentage once the previous window is a meaningful baseline", () => {
    expect(computeGrowthRate(18, 12, t)).toEqual({
      value: "+50%",
      trend: "up",
      sub: 'reports.kpi.sub.growthVsPrevious:{"recent":18,"prior":12}',
    });
    expect(computeGrowthRate(5, 10, t).value).toBe("-50%");
    expect(computeGrowthRate(5, 10, t).trend).toBe("down");
    expect(computeGrowthRate(7, 7, t)).toMatchObject({ value: "0%", trend: "flat" });
  });

  it("reports the absolute change instead of an inflated percentage on a tiny baseline", () => {
    // Regression: 450 imported records vs 1 rendered "+44900%".
    expect(computeGrowthRate(450, 1, t)).toEqual({
      value: "+449",
      trend: "up",
      sub: 'reports.kpi.sub.growthVsPrevious:{"recent":450,"prior":1}',
    });
    expect(computeGrowthRate(1, 4, t)).toMatchObject({ value: "-3", trend: "down" });
    expect(computeGrowthRate(3, 0, t)).toEqual({
      value: "+3",
      trend: "up",
      sub: 'reports.kpi.sub.growthNewLast30d:{"count":3}',
    });
    expect(computeGrowthRate(0, 0, t)).toMatchObject({ value: "0", trend: "flat" });
  });
});

describe("computeDerivedKpiMetrics growth source", () => {
  const studentMetrics = {
    total: 13,
    active: 13,
    inactive: 0,
    suspended: 0,
    newThisPeriod: 2,
    newPriorPeriod: 1,
  };
  const contactAnalytics = {
    total: 900,
    activeCount: 900,
    whatsappCount: 0,
    whatsappRate: 0,
    missingInfoCount: 0,
    newThisPeriod: 450,
    newLast30Days: 450,
    newPrior30Days: 1,
    hasSignupDates: true,
    growthRecentSignups30d: 450,
    growthPriorSignups30d: 1,
  };

  it("uses student registrations, not contact imports, on the Students tab", () => {
    const derived = computeDerivedKpiMetrics({
      category: "students",
      contactAnalytics,
      studentMetrics,
      t,
    });
    expect(derived.growthValue).toBe("+1");
    expect(derived.growthSub).toBe('reports.kpi.sub.growthVsPrevious:{"recent":2,"prior":1}');
    expect(derived.hasGrowthData).toBe(true);
  });

  it("uses the cross-module student metrics on the Sessions tab", () => {
    const derived = computeDerivedKpiMetrics({
      category: "sessions",
      contactAnalytics,
      auxiliaryStudentMetrics: { ...studentMetrics, newThisPeriod: 12, newPriorPeriod: 8 },
      t,
    });
    expect(derived.growthValue).toBe("+50%");
  });

  it("hides the card when there are no students", () => {
    const derived = computeDerivedKpiMetrics({ category: "students", contactAnalytics, t });
    expect(derived.hasGrowthData).toBe(false);
  });

  it("keeps contact signups as the source on the Contacts tab", () => {
    const derived = computeDerivedKpiMetrics({ category: "contacts", contactAnalytics, t });
    expect(derived.growthValue).toBe("+449");
    expect(derived.hasGrowthData).toBe(true);
  });
});
