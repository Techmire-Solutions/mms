import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SectionStaffPanel } from "./SectionStaffPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@mms/fe-core/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../host/useWorkspaceToday", () => ({ useWorkspaceToday: () => "2026-04-15" }));
const assign = vi.hoisted(() => vi.fn());
vi.mock("../../hooks/useSectionStaff", () => ({
  useSectionStaff: () => ({ data: [] }),
  useSectionStaffMutations: () => ({
    assign: { mutateAsync: assign, isPending: false },
    end: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

describe("SectionStaffPanel", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    assign.mockClear();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("validates a missing faculty instead of disabling assign", async () => {
    await act(async () => {
      root.render(<SectionStaffPanel sectionId="sec-1" allFaculty={[]} />);
    });

    const assignBtn = [...document.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("sessions.staff.assign"),
    );
    expect(assignBtn?.disabled).toBe(false);
    await act(async () => assignBtn?.click());

    expect(assign).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("common.formPleaseFixErrors");
  });
});
