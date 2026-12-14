import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClassesTab } from "./ClassesTab";
import type { Session } from "../../lib/sessionsData";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("../../host/useAcademicTerms", () => ({
  useAcademicTerms: () => ({ class: { singular: "Class", plural: "Classes" } }),
}));
vi.mock("../../host/facultyCollection", () => ({ useFacultyByIds: () => ({ data: [] }) }));
vi.mock("../../host/useMessageComposerState", () => ({
  useMessageComposerState: () => ({
    messagingTarget: null,
    openComposer: vi.fn(),
    closeComposer: vi.fn(),
  }),
}));
vi.mock("../../host/TenantMessageComposerLauncher", () => ({
  TenantMessageComposerLauncher: () => null,
}));
vi.mock("./ClassCard", () => ({
  ClassCard: ({ canDelete }: { canDelete?: boolean }) => (
    <div data-testid="class-card" data-can-delete={String(canDelete)} />
  ),
}));
vi.mock("./ClassModal", () => ({
  ClassModal: ({ open }: { open: boolean }) => (open ? <div data-testid="class-modal" /> : null),
}));

const baseSession: Session = {
  id: "s-1",
  name: "Fall",
  type: "Hifz",
  startDate: "2026-01-01",
  endDate: "2026-12-31",
  status: "open",
  currency: "PKR",
  baseFee: 100,
  classes: [],
  faculty: [],
};

function makeClass(id: string) {
  return {
    id,
    name: id,
    room: "",
    gender: "mixed",
    minAge: 5,
    maxAge: 10,
    maxStudents: 20,
    enrolled: 0,
    status: "active",
    fees: [],
    schedules: [],
    discounts: [],
    timetables: [],
    refreshments: [],
    scholarships: [],
    budgets: [],
  } as never;
}

describe("ClassesTab", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("offers a create action in the empty state", async () => {
    await act(async () => {
      root.render(<ClassesTab session={baseSession} onUpdate={vi.fn()} canWrite />);
    });
    const classButtons = Array.from(document.querySelectorAll("button")).filter((button) =>
      button.textContent?.includes("Class"),
    );
    expect(classButtons.length).toBeGreaterThanOrEqual(2);
    await act(async () => classButtons[classButtons.length - 1]?.click());
    expect(container.querySelector("[data-testid='class-modal']")).not.toBeNull();
  });

  it("does not offer class delete while the session structure is locked", async () => {
    await act(async () => {
      root.render(
        <ClassesTab
          session={{
            ...baseSession,
            status: "in_progress",
            classes: [makeClass("c-1")],
          }}
          onUpdate={vi.fn()}
          canWrite
        />,
      );
    });
    expect(
      container.querySelector("[data-testid='class-card']")?.getAttribute("data-can-delete"),
    ).toBe("false");
  });
});
