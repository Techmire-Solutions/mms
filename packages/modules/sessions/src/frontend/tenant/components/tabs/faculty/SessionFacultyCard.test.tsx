import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SessionFacultyCard } from "./SessionFacultyCard";

vi.mock("@mms/fe-core/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe("SessionFacultyCard", () => {
  it("includes the faculty name in edit/delete accessible labels", () => {
    const html = renderToStaticMarkup(
      <SessionFacultyCard
        item={
          {
            id: "sf-1",
            facultyName: "Ahmad",
            role: "Lead Instructor",
            status: "active",
          } as never
        }
        canMutate
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(html).toContain('aria-label="sessions.faculty.editAria Ahmad"');
    expect(html).toContain('aria-label="sessions.faculty.deleteAria Ahmad"');
  });
});
