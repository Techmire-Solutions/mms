import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ExaminationFormFields } from "./ExaminationFormFields";

vi.mock("@/hooks/useAcademicCatalog", () => ({
  useAcademicCatalogItems: () => ({ data: [] }),
  useExaminationSubjects: () => ({ data: [] }),
  useAcademicCatalogActions: () => ({
    save: vi.fn(),
    remove: vi.fn(),
    restore: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("../host/usePermissions", () => ({
  useModulePermissions: () => ({
    canRead: true,
    canWrite: true,
    canDelete: false,
    canEditSetup: false,
  }),
}));

vi.mock("@mms/ui", async (importOriginal: any) => {
  const actual = await (importOriginal as any)("@mms/ui");
  return {
    ...actual,

    SectionCard: ({ children, title }: { children?: React.ReactNode; title?: React.ReactNode }) => (
      <div data-testid="section-card">
        <h3>{title}</h3>
        {children}
      </div>
    ),
  };
});

vi.mock("@mms/fe-core/components/FormPrimitives", () => ({
  Field: ({ children, label }: { children?: React.ReactNode; label?: React.ReactNode }) => (
    <div>
      <label>{label}</label>
      {children}
    </div>
  ),
}));

vi.mock("@mms/fe-core/components/FormSelect", () => ({
  FormSelect: ({
    options,
    value,
  }: {
    options: Array<{ value: string; label: React.ReactNode }>;
    value?: unknown;
  }) => (
    <select
      data-testid="form-select"
      defaultValue={value as string | number | readonly string[] | undefined}
    >
      {options.map((o: { value: string; label: React.ReactNode }) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));

vi.mock("@mms/fe-core/components/DatePicker", () => ({
  DatePicker: ({ value }: { value?: unknown }) => (
    <input
      data-testid="date-picker"
      defaultValue={value as string | number | readonly string[] | undefined}
    />
  ),
}));

describe("ExaminationFormFields Component", () => {
  it("explains the empty class list instead of rendering a blank required field", () => {
    const html = renderToStaticMarkup(
      <ExaminationFormFields
        t={((key: string) => key) as unknown as never}
        errors={{}}
        examDraft={{
          name: "Annual Exam",
          subject: "Hifz",
          totalMarks: 100,
          passingMarks: 50,
          duration: 90,
          date: "2025-01-01",
          classIds: [],
          description: "",
          status: "upcoming",
        }}
        exam={null}
        classes={[]}
        updateDraft={vi.fn()}
        getFieldError={() => undefined}
      />,
    );

    expect(html).toContain("examinations.form.noClasses");
  });

  it("renders exam input fields and assigned classes", () => {
    const html = renderToStaticMarkup(
      <ExaminationFormFields
        t={((key: string) => key) as unknown as never}
        errors={{}}
        examDraft={{
          name: "Annual Exam",
          subject: "Hifz",
          totalMarks: 100,
          passingMarks: 50,
          duration: 90,
          date: "2025-01-01",
          classIds: ["cls-1"],
          description: "Details here",
          status: "upcoming",
        }}
        exam={null}
        classes={[{ id: "cls-1", name: "Class 1" }]}
        updateDraft={vi.fn()}
        getFieldError={() => undefined}
      />,
    );

    expect(html).toContain("Annual Exam");
    expect(html).toContain("Class 1");
    expect(html).toContain("examinations.form.section.parameters");
  });
});
