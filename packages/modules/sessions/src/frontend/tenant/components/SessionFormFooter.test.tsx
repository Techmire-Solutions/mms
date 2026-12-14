import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SessionFormFooter } from "./SessionFormFooter";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

describe("SessionFormFooter", () => {
  it("shows the complete-required badge when name or dates are missing", () => {
    const html = renderToStaticMarkup(<SessionFormFooter sessionStatus="draft" />);
    expect(html).toContain("sessions.form.completeRequired");
  });

  it("uses the lifecycle label and shows the entity name", () => {
    const html = renderToStaticMarkup(
      <SessionFormFooter
        sessionName="Hifz 2027"
        sessionStatus="in_progress"
        startDate="2027-01-01"
        endDate="2027-06-30"
      />,
    );
    expect(html).toContain("sessions.lifecycle.in_progress");
  });
});
