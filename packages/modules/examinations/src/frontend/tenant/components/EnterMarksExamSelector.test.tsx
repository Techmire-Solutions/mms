import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { EnterMarksExamSelector } from "./EnterMarksExamSelector";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const exams = [
  { id: "ex-1", name: "Mid-Term" },
  { id: "ex-2", name: "Final" },
] as never;

describe("EnterMarksExamSelector", () => {
  it("uses a high-contrast selected state", () => {
    const html = renderToStaticMarkup(
      <EnterMarksExamSelector
        exams={exams}
        selectedExam="ex-1"
        isDirty={false}
        onSelect={vi.fn()}
      />,
    );
    const doc = new DOMParser().parseFromString(html, "text/html");
    const selected = doc.querySelector('[role="radio"][aria-checked="true"]');

    expect(selected?.className).toContain("bg-primary");
    expect(selected?.className).toContain("text-primary-foreground");
    expect(selected?.className).not.toContain("text-primary ");
  });
});
