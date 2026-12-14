import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SectionStudentRolesPanel } from "./SectionStudentRolesPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@mms/fe-core/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../host/useWorkspaceToday", () => ({ useWorkspaceToday: () => "2026-04-15" }));
vi.mock("../../host/enrollmentsCollection", () => ({ useEnrollmentsCollection: () => [] }));
const addRole = vi.hoisted(() => vi.fn());
vi.mock("../../hooks/useSectionStaff", () => ({
  useSectionStudentRoles: () => ({ data: [] }),
  useSectionStaffMutations: () => ({
    addRole: { mutateAsync: addRole, isPending: false },
    endRole: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

describe("SectionStudentRolesPanel", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    addRole.mockClear();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("validates a missing enrollment instead of disabling add", async () => {
    await act(async () => {
      root.render(<SectionStudentRolesPanel sectionId="sec-1" classId="cls-1" />);
    });

    const addBtn = [...document.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("sessions.studentRoles.add"),
    );
    expect(addBtn?.disabled).toBe(false);
    await act(async () => addBtn?.click());

    expect(addRole).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("common.formPleaseFixErrors");
  });
});
