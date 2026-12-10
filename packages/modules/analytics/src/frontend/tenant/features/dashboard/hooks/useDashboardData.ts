import { useCallback, useMemo } from "react";
import { useDashboardSummaryQuery } from "./useDashboardSummaryQuery";
import {
  todayISO,
  type StudentsCommandMetricsSnapshot,
  type FacultyCommandMetricsSnapshot,
  type ContactsCommandMetricsSnapshot,
  type SessionsCommandMetricsSnapshot,
  type AttendanceCommandMetricsSnapshot,
  type FinanceCommandMetricsSnapshot,
  type HasanatCommandMetricsSnapshot,
  type QuestionBankCommandMetricsSnapshot,
  type AccountingCommandMetricsSnapshot,
} from "@mms/contracts";

export interface DashboardCollectionData {
  studentsTotal: number;
  facultyTotal: number;
  contactsTotal: number;
  sessionsTotal: number;
  studentMetricsInactive: number;
  studentMetricsActive: number;
  studentMetricsNew: number;
  facultyMetricsNew: number;
  contactMetricsNew: number;
  studentMetrics?: StudentsCommandMetricsSnapshot;
  facultyMetrics?: FacultyCommandMetricsSnapshot;
  contactMetrics?: ContactsCommandMetricsSnapshot;
  sessionsMetrics?: SessionsCommandMetricsSnapshot;
  attendanceMetrics?: AttendanceCommandMetricsSnapshot;
  financeMetrics?: FinanceCommandMetricsSnapshot;
  hasanatMetrics?: HasanatCommandMetricsSnapshot;
  questionBankMetrics?: QuestionBankCommandMetricsSnapshot;
  accountingMetrics?: AccountingCommandMetricsSnapshot;
  isLoading?: boolean;
  /** The composite summary request failed; the dashboard shows a retry affordance. */
  summaryError?: boolean;
  /** Re-runs the composite summary request. */
  retrySummary?: () => void;
}

/** Data shape consumed by the card/trend builders (kept named for test fixtures). */
export type DashboardData = DashboardCollectionData;

/**
 * Loads dashboard KPI values from the composite `/api/dashboard/summary` request.
 *
 * The summary is the single source of truth: `DASHBOARD_SUMMARY_SECTIONS` covers
 * every domain the dashboard can show, and the server already intersects the
 * requested sections with the caller's readable ones. The per-module metric
 * hooks this hook used to fall back to are therefore dead weight on the boot
 * path — they pulled every module's collection graph (thousands of modules,
 * ~70 KiB Brotli and ~100 requests) into the dashboard's initial closure while
 * only ever running after the summary had already failed. A failed summary now
 * surfaces a retry action instead of a second, slower data path.
 */
export function useDashboardData(): DashboardCollectionData {
  // One date per render: the summary key must never straddle midnight.
  const today = todayISO();
  const { summary, isLoading, isPending, isError, refetch } = useDashboardSummaryQuery(today);

  const studentMetrics = summary?.students;
  const facultyMetrics = summary?.faculty;
  const contactMetrics = summary?.contacts;
  const sessionsMetrics = summary?.sessions;
  const attendanceMetrics = summary?.attendance;
  const financeMetrics = summary?.finance;
  const hasanatMetrics = summary?.hasanat;
  const questionBankMetrics = summary?.questionBank;
  const accountingMetrics = summary?.accounting;

  const retrySummary = useCallback(() => void refetch(), [refetch]);

  const studentsTotal = studentMetrics?.total ?? 0;
  const facultyTotal = facultyMetrics?.total ?? 0;
  const contactsTotal = contactMetrics?.total ?? 0;
  const sessionsTotal = sessionsMetrics?.total ?? 0;
  const isLoadingData = isLoading || isPending;

  // Stable identity so downstream card/trend memos only recompute on new data.
  return useMemo(
    () => ({
      studentsTotal,
      facultyTotal,
      contactsTotal,
      sessionsTotal,
      studentMetricsInactive: studentMetrics?.inactive ?? 0,
      studentMetricsActive: studentMetrics?.active ?? 0,
      studentMetricsNew: studentMetrics?.newThisPeriod ?? 0,
      facultyMetricsNew: facultyMetrics?.newThisPeriod ?? 0,
      contactMetricsNew: contactMetrics?.newThisPeriod ?? 0,
      studentMetrics,
      facultyMetrics,
      contactMetrics,
      sessionsMetrics,
      attendanceMetrics,
      financeMetrics,
      hasanatMetrics,
      questionBankMetrics,
      accountingMetrics,
      isLoading: isLoadingData,
      summaryError: isError,
      retrySummary,
    }),
    [
      studentsTotal,
      facultyTotal,
      contactsTotal,
      sessionsTotal,
      studentMetrics,
      facultyMetrics,
      contactMetrics,
      sessionsMetrics,
      attendanceMetrics,
      financeMetrics,
      hasanatMetrics,
      questionBankMetrics,
      accountingMetrics,
      isLoadingData,
      isError,
      retrySummary,
    ],
  );
}
