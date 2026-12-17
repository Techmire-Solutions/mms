import { formatNumber } from "@mms/contracts";
import type {
  AttendanceCommandMetricsSnapshot,
  FinanceCommandMetricsSnapshot,
  HasanatCommandMetricsSnapshot,
  SessionsCommandMetricsSnapshot,
  ExaminationsCommandMetricsSnapshot,
} from "@mms/contracts";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import type { ContactKPIAnalytics, EntityKPIMetrics } from "./kpiSummaryTypes";
import { computeGrowthRate } from "./kpiGrowthRate";

interface DerivedKpiMetrics {
  attendanceRate: number;
  collected: number;
  outstanding: number;
  outstandingInvoiceCount: number;
  totalHasanat: number;
  passRate: number;
  capacityUsed: number;
  classesCount: number;
  growthValue: string;
  growthTrend: "up" | "down" | "flat";
  growthSub: string;
  hasGrowthData: boolean;
  totalStudentsValue: string;
  totalStudentsSub: string;
  totalStudentsTrend: "up" | "down" | "flat";
  totalStudentsVelocity?: string;
  attendanceTrend: "up" | "down" | "flat";
  feesTrend: "up" | "down" | "flat";
  outstandingTrend: "up" | "down" | "flat";
  hasanatTrend: "up" | "down" | "flat";
  sessionsTrend: "up" | "down" | "flat";
  hasAttendanceData: boolean;
  hasFinanceData: boolean;
  hasHasanatData: boolean;
  hasExamData: boolean;
  hasSessionsData: boolean;
}

function trendFromDelta(delta: number): "up" | "down" | "flat" {
  if (delta > 0) return "up";
  if (delta < 0) return "down";
  return "flat";
}

function trendFromChange(current: number, previous: number): "up" | "down" | "flat" {
  if (previous > 0) {
    const delta = current - previous;
    return trendFromDelta(delta);
  }
  return current > 0 ? "up" : "flat";
}

interface ComputeDerivedKpiMetricsOptions {
  category: string;
  contactAnalytics?: ContactKPIAnalytics;
  studentMetrics?: EntityKPIMetrics;
  auxiliaryStudentMetrics?: EntityKPIMetrics;
  attendanceMetrics?: AttendanceCommandMetricsSnapshot;
  financeMetrics?: FinanceCommandMetricsSnapshot;
  hasanatMetrics?: HasanatCommandMetricsSnapshot;
  sessionsMetrics?: SessionsCommandMetricsSnapshot;
  examinationsMetrics?: ExaminationsCommandMetricsSnapshot;
  t: TranslationFunction;
}

export function computeDerivedKpiMetrics({
  category,
  contactAnalytics,
  studentMetrics,
  auxiliaryStudentMetrics,
  attendanceMetrics,
  financeMetrics,
  hasanatMetrics,
  sessionsMetrics,
  examinationsMetrics,
  t,
}: ComputeDerivedKpiMetricsOptions): DerivedKpiMetrics {
  const isStudentsCategory = category === "students";

  let totalStudentsValue = "0";
  let totalStudentsSub = t("reports.kpi.sub.noStudents");
  let totalStudentsTrend: DerivedKpiMetrics["totalStudentsTrend"] = "flat";
  let totalStudentsVelocity: string | undefined;
  if (category === "contacts" && contactAnalytics) {
    totalStudentsValue = String(contactAnalytics.total);
    totalStudentsSub = t("reports.kpi.sub.newRecentlyCount", {
      count: contactAnalytics.newLast30Days,
    });
    totalStudentsTrend =
      contactAnalytics.newLast30Days >= contactAnalytics.newPrior30Days ? "up" : "down";
    totalStudentsVelocity =
      contactAnalytics.newPrior30Days > 0
        ? `${Math.round(((contactAnalytics.newLast30Days - contactAnalytics.newPrior30Days) / contactAnalytics.newPrior30Days) * 100)}%`
        : `+${contactAnalytics.newLast30Days}`;
  } else if (category === "contacts") {
    totalStudentsSub = t("reports.kpi.sub.noContacts");
  } else {
    const metrics = isStudentsCategory ? studentMetrics : auxiliaryStudentMetrics;
    totalStudentsValue = String(metrics?.total ?? 0);
    totalStudentsSub = t("reports.kpi.sub.activeNow", { count: metrics?.active ?? 0 });
    totalStudentsTrend = (metrics?.newThisPeriod ?? 0) > 0 ? "up" : "flat";
  }

  const attendanceRate =
    attendanceMetrics?.overallPresentRate ?? attendanceMetrics?.selectedDatePresentRate ?? 0;
  const collected = financeMetrics?.collectedTotal ?? 0;
  const outstanding = financeMetrics?.outstandingBalance ?? 0;
  const outstandingInvoiceCount = financeMetrics?.outstanding ?? 0;
  const totalHasanat = hasanatMetrics?.totalPointsDistributed ?? 0;
  const passRate = examinationsMetrics?.passRate ?? 0;

  const capacity = sessionsMetrics?.totalCapacity ?? 0;
  const enrolled = sessionsMetrics?.totalEnrolled ?? 0;
  const capacityUsed = capacity > 0 ? Math.round((enrolled / capacity) * 100) : 0;
  const classesCount = sessionsMetrics?.totalClasses ?? 0;

  // Growth follows the tab's own population: contact signups on Contacts,
  // student registrations elsewhere (never contact imports on Students).
  let growthValue = "0";
  let growthTrend: DerivedKpiMetrics["growthTrend"] = "flat";
  let growthSub = t("reports.kpi.sub.noSignupDates");
  let hasGrowthData = false;
  const growthStudents = isStudentsCategory ? studentMetrics : auxiliaryStudentMetrics;
  const growthCounts =
    category === "contacts"
      ? contactAnalytics?.hasSignupDates
        ? {
            recent: contactAnalytics.growthRecentSignups30d,
            prior: contactAnalytics.growthPriorSignups30d,
          }
        : undefined
      : growthStudents && growthStudents.total > 0
        ? { recent: growthStudents.newThisPeriod, prior: growthStudents.newPriorPeriod ?? 0 }
        : undefined;
  if (growthCounts) {
    const growth = computeGrowthRate(growthCounts.recent, growthCounts.prior, t);
    growthValue = growth.value;
    growthTrend = growth.trend;
    growthSub = growth.sub;
    hasGrowthData = true;
  }

  return {
    attendanceRate,
    collected,
    outstanding,
    outstandingInvoiceCount,
    totalHasanat,
    passRate,
    capacityUsed,
    classesCount,
    growthValue,
    growthTrend,
    growthSub,
    hasGrowthData,
    totalStudentsValue,
    totalStudentsSub,
    totalStudentsTrend,
    totalStudentsVelocity,
    attendanceTrend: trendFromDelta(
      (attendanceMetrics?.selectedDatePresentRate ?? 0) -
        (attendanceMetrics?.priorDatePresentRate ?? 0),
    ),
    feesTrend: trendFromChange(
      financeMetrics?.collectedThisMonth ?? 0,
      financeMetrics?.collectedPrevMonth ?? 0,
    ),
    outstandingTrend: trendFromChange(
      financeMetrics?.outstandingThisMonth ?? 0,
      financeMetrics?.outstandingPrevMonth ?? 0,
    ),
    hasanatTrend: trendFromChange(
      hasanatMetrics?.pointsThisWeek ?? 0,
      hasanatMetrics?.pointsLastWeek ?? 0,
    ),
    sessionsTrend: trendFromChange(
      sessionsMetrics?.sessionsThisWeek ?? 0,
      sessionsMetrics?.sessionsLastWeek ?? 0,
    ),
    hasAttendanceData: (attendanceMetrics?.total ?? 0) > 0,
    hasFinanceData: (financeMetrics?.totalInvoices ?? 0) > 0,
    hasHasanatData: (hasanatMetrics?.distributed ?? 0) > 0 || totalHasanat > 0,
    hasExamData:
      (examinationsMetrics?.totalResults ?? 0) > 0 && (examinationsMetrics?.total ?? 0) > 0,
    hasSessionsData: (sessionsMetrics?.total ?? 0) > 0,
  };
}

export { formatNumber };
