import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SessionSchema, type SessionCompletionRow } from "@mms/contracts";
import { SessionCompletionTab } from "./SessionCompletionTab";

const rows: SessionCompletionRow[] = [
  {
    enrollmentId: "e1",
    studentId: "s1",
    studentName: "Ali",
    className: "Batch A",
    attendancePct: 92.5,
    examsPassed: true,
    status: "completed",
    shortfalls: [],
    completedAt: "2026-03-31T10:00:00Z",
    certificateIssuedAt: null,
    unmarkedDays: 0,
    unfinalizedExams: 0,
    outstandingDues: 0,
    stale: false,
  },
  {
    enrollmentId: "e2",
    studentId: "s2",
    studentName: "Bilal",
    className: "Batch A",
    attendancePct: 50,
    examsPassed: false,
    status: "not_completed",
    shortfalls: ["attendance_below", "exam_not_passed"],
    completedAt: null,
    certificateIssuedAt: null,
    unmarkedDays: 0,
    unfinalizedExams: 0,
    outstandingDues: 0,
    stale: false,
  },
  // Stale completedAt after a criteria change: computed status is not_completed, so it must not
  // count toward the issue-all total.
  {
    enrollmentId: "e3",
    studentId: "s3",
    studentName: "Hamza",
    className: "Batch A",
    attendancePct: 40,
    examsPassed: true,
    status: "not_completed",
    shortfalls: ["attendance_below"],
    completedAt: "2026-03-31T10:00:00Z",
    certificateIssuedAt: null,
    unmarkedDays: 0,
    unfinalizedExams: 0,
    outstandingDues: 0,
    stale: false,
  },
];

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}:${Object.values(vars).join(",")}` : key,
  }),
}));
vi.mock("../../host/useAcademicTerms", () => ({
  useAcademicTerms: () => ({ class: { singular: "Halaqa", plural: "Halaqas" } }),
}));
vi.mock("../../host/BrandingPaletteContext.js", () => ({
  useBrandPalette: () => ({ primary: "hsl(var(--primary))", secondary: "" }),
}));
vi.mock("../../hooks/useSessionCompletion", () => ({
  useSessionCompletion: () => ({ data: rows, isLoading: false, isError: false }),
  useSessionCompletionActions: () => ({
    evaluate: vi.fn(),
    issueCertificates: vi.fn(),
    isPending: false,
  }),
}));

const session = SessionSchema.parse({
  id: "course",
  name: "Tajweed",
  minAttendancePct: 75,
  requiresExamPass: true,
});

describe("SessionCompletionTab", () => {
  it("given evaluated rows, should show each standing with its shortfalls", () => {
    // Act
    const html = renderToStaticMarkup(<SessionCompletionTab session={session} canWrite />);

    // Assert
    expect(html).toContain("sessions.completion.criteriaSummary:75%,common.yes");
    expect(html).toContain("92.5%");
    expect(html).toContain("sessions.completion.shortfall.attendanceBelow");
    expect(html).toContain("sessions.completion.shortfall.examNotPassed");
    expect(html).toContain("Halaqa");
  });

  it("given a writer, should offer evaluation and certificates for completed students only", () => {
    // Act
    const html = renderToStaticMarkup(<SessionCompletionTab session={session} canWrite />);

    // Assert
    expect(html).toContain("sessions.completion.evaluate");
    expect(html).toContain("sessions.completion.issueAll:1");
  });

  it("given no completion criteria, should explain why evaluation is blocked", () => {
    // Arrange
    const noCriteria = SessionSchema.parse({ id: "course", name: "Tajweed" });

    // Act
    const html = renderToStaticMarkup(
      <SessionCompletionTab session={noCriteria} canWrite onEdit={vi.fn()} />,
    );

    // Assert
    expect(html).toContain("sessions.completion.noCriteria");
    expect(html).toContain("common.edit");
  });

  it("given a reader, should hide the evaluation actions", () => {
    // Act
    const html = renderToStaticMarkup(<SessionCompletionTab session={session} canWrite={false} />);

    // Assert
    expect(html).not.toContain("sessions.completion.evaluate");
  });
});
