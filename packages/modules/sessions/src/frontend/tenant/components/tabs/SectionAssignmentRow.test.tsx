import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SectionAssignmentRow } from "./SectionAssignmentRow";

vi.mock("@mms/fe-core/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("../../host/useWorkspaceToday", () => ({ useWorkspaceToday: () => "2026-04-15" }));

describe("SectionAssignmentRow", () => {
  it("includes the person name in the end-assignment accessible label", () => {
    const html = renderToStaticMarkup(
      <SectionAssignmentRow
        assignment={{
          id: "a-1",
          startOn: "2026-01-01",
          endOn: null,
          facultyName: "Ahmad",
          role: "class_teacher",
        }}
        onEnd={vi.fn()}
      />,
    );

    expect(html).toContain('aria-label="sessions.staff.end Ahmad"');
  });
});
