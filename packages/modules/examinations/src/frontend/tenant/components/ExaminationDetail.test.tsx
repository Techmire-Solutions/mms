import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ExaminationDetail } from "./ExaminationDetail";
import type { Exam } from "@mms/contracts";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

// Mirrors the real shell's derived `archived` contract: banner + restore action when
// the record is soft-deleted, edit action otherwise.
vi.mock("@mms/fe-core/components/DetailDrawerShell", () => ({
  DetailDrawerShell: ({
    children,
    title,
    archived,
  }: {
    children?: React.ReactNode;
    title?: React.ReactNode;
    archived?: {
      deletedAt?: unknown;
      canRestore?: boolean;
      canEdit?: boolean;
      onRestore?: () => void;
      onEdit?: () => void;
    };
  }) => {
    const isArchived = Boolean(archived?.deletedAt);
    return (
      <div data-testid="detail-drawer">
        <h2>{title}</h2>
        {isArchived ? <div data-testid="archived-banner" /> : null}
        {isArchived && archived?.canRestore && archived?.onRestore ? (
          <button data-testid="drawer-restore" type="button" />
        ) : null}
        {!isArchived && archived?.canEdit && archived?.onEdit ? (
          <button data-testid="drawer-edit" type="button" />
        ) : null}
        {children}
      </div>
    );
  },
}));

vi.mock("./ExamEligibilitySection", () => ({
  ExamEligibilitySection: () => <div data-testid="exam-eligibility" />,
}));

const mockExam: Exam = {
  id: "ex-1",
  name: "Final Examination",
  subject: "Quran Recitation",
  date: "2025-01-01",
  duration: 90,
  totalMarks: 100,
  passingMarks: 60,
  classIds: ["cls-1"],
  status: "upcoming",
  description: "Comprehensive exam on Tajweed rules.",
  createdAt: "2025-01-01T00:00:00Z",
  updatedAt: "2025-01-01T00:00:00Z",
};

describe("ExaminationDetail Component", () => {
  it("renders exam details including title and description", () => {
    const html = renderToStaticMarkup(<ExaminationDetail exam={mockExam} onClose={vi.fn()} />);

    expect(html).toContain("Final Examination");
    expect(html).toContain("Comprehensive exam on Tajweed rules.");
  });

  it("shows the archive banner and restore action for a soft-deleted exam", () => {
    const html = renderToStaticMarkup(
      <ExaminationDetail
        exam={{ ...mockExam, deletedAt: "2026-01-01T00:00:00.000Z" }}
        onClose={vi.fn()}
        canDelete
        onRestore={vi.fn()}
      />,
    );

    expect(html).toContain('data-testid="archived-banner"');
    expect(html).toContain('data-testid="drawer-restore"');
    expect(html).not.toContain('data-testid="drawer-edit"');
    expect(html).not.toContain('data-testid="exam-eligibility"');
  });

  it("shows the edit action and no archive chrome for a live exam", () => {
    const html = renderToStaticMarkup(
      <ExaminationDetail exam={mockExam} onClose={vi.fn()} onEdit={vi.fn()} />,
    );

    expect(html).not.toContain('data-testid="archived-banner"');
    expect(html).not.toContain('data-testid="drawer-restore"');
    expect(html).toContain('data-testid="drawer-edit"');
  });
});
