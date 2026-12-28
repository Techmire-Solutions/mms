import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "../lib/sessionsData";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  permissions: { canWrite: true, canOverrideLock: false },
  tabCanWrite: undefined as boolean | undefined,
}));

vi.mock("@mms/fe-core/i18n", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock("../host/useAcademicTerms", () => ({
  useAcademicTerms: () => ({ class: { plural: "Classes" } }),
}));
vi.mock("../host/usePermissions", () => ({
  useModulePermissions: () => h.permissions,
}));
vi.mock("../hooks/sessionLifecycleDisplay", () => ({
  sessionLifecycleDisplay: () => ({ statusConfig: {} }),
}));
vi.mock("@mms/fe-core/components/DetailDrawerShell", () => {
  // SessionDetail uses the real compound export `DetailDrawerShell.RestoreOrEditAction`,
  // so the mock must carry it or React receives `undefined` as a component type.
  const RestoreOrEditAction = ({ canEdit }: { canEdit?: boolean }) =>
    canEdit ? <button data-testid="edit-session" /> : null;
  const DetailDrawerShell = ({
    children,
    subtitle,
    headerActions,
    headerExtra,
    size,
  }: {
    children: React.ReactNode;
    subtitle?: React.ReactNode;
    headerActions?: React.ReactNode;
    headerExtra?: React.ReactNode;
    size?: string;
  }) => (
    <div data-testid="drawer" data-size={size}>
      {subtitle}
      <div data-testid="drawer-actions">{headerActions}</div>
      <div data-testid="drawer-extra">{headerExtra}</div>
      {children}
    </div>
  );
  DetailDrawerShell.RestoreOrEditAction = RestoreOrEditAction;
  return { DetailDrawerShell };
});
vi.mock("@mms/fe-core/components/DetailDrawerArchiveChrome", () => ({
  DrawerSyncStatusFooter: () => null,
}));
vi.mock("@mms/fe-core/components/StatusBadge", () => ({ StatusBadge: () => null }));
vi.mock("@mms/ui/app/SubTabBar", () => ({
  SubTabBar: ({
    tabs,
    value,
    onChange,
  }: {
    tabs: readonly { key: string; label: string }[];
    value: string;
    onChange: (key: string) => void;
  }) => (
    <div role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={value === tab.key}
          onClick={() => onChange(tab.key)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  ),
}));
vi.mock("./SessionArchivedBanner", () => ({
  SessionArchivedBanner: () => null,
}));
vi.mock("./SessionLifecycleBar", () => ({
  SessionLifecycleBar: () => <div data-testid="lifecycle" />,
}));
vi.mock("./SessionMessageActions", () => ({
  SessionMessageActions: () => <div data-testid="message" />,
}));
vi.mock("./tabs/ClassesTab", () => ({
  ClassesTab: ({ canWrite }: { canWrite: boolean }) => {
    h.tabCanWrite = canWrite;
    return <div data-testid="classes-tab" />;
  },
}));
vi.mock("./tabs/FacultyManagementTab", () => ({
  FacultyManagementTab: () => null,
}));
vi.mock("./tabs/BudgetTab", () => ({ BudgetTab: () => null }));
vi.mock("./tabs/RegistrationLinksTab", () => ({
  RegistrationLinksTab: () => null,
}));
vi.mock("./tabs/SessionActivityTab", () => ({
  SessionActivityTab: () => null,
}));
vi.mock("./tabs/SessionCompletionTab", () => ({
  SessionCompletionTab: () => null,
}));

import { SessionDetail } from "./SessionDetail";

const described = {
  ...({
    id: "sess-2",
    name: "Described Hifz",
    type: "Hifz",
    status: "open",
    startDate: "2026-01-01",
    endDate: "2026-12-31",
    baseFee: 100,
    currency: "PKR",
    classes: [],
    faculty: [],
  } as unknown as Session),
  description: "Evening Hifz program for working students.",
};

const archived = {
  id: "sess-archived",
  name: "Archived Hifz",
  type: "Hifz",
  status: "completed",
  startDate: "2024-01-01",
  endDate: "2024-12-31",
  baseFee: 100,
  currency: "PKR",
  classes: [],
  faculty: [],
  deletedAt: "2026-01-01T00:00:00Z",
} as unknown as Session;

const completed = {
  id: "sess-1",
  name: "Completed Hifz",
  type: "Hifz",
  status: "completed",
  startDate: "2025-01-01",
  endDate: "2025-12-31",
  baseFee: 100,
  currency: "PKR",
  classes: [],
  faculty: [],
} as unknown as Session;

describe("SessionDetail terminal-session permissions", () => {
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

  it("shows the session description in the drawer header", async () => {
    h.permissions = { canWrite: true, canOverrideLock: false };
    await act(async () => {
      root.render(
        <SessionDetail session={described} onClose={vi.fn()} onUpdate={vi.fn()} onEdit={vi.fn()} />,
      );
    });
    expect(container.textContent).toContain("Evening Hifz program for working students.");
  });

  it.each([
    { width: "phone", wide: false },
    { width: "desktop", wide: true },
  ])("pins session actions in the header only on desktop ($width)", async ({ wide }) => {
    h.permissions = { canWrite: true, canOverrideLock: false };
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: wide,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    try {
      await act(async () => {
        root.render(
          <SessionDetail
            session={described}
            onClose={vi.fn()}
            onUpdate={vi.fn()}
            onEdit={vi.fn()}
          />,
        );
      });
      expect(container.querySelectorAll('[data-testid="message"]')).toHaveLength(1);
      expect(container.querySelectorAll('[data-testid="lifecycle"]')).toHaveLength(1);
      expect(
        Boolean(container.querySelector('[data-testid="drawer-actions"] [data-testid="message"]')),
      ).toBe(wide);
      expect(
        Boolean(container.querySelector('[data-testid="drawer-extra"] [data-testid="lifecycle"]')),
      ).toBe(wide);
    } finally {
      window.matchMedia = original;
    }
  });

  it("uses the 2xl drawer width", async () => {
    h.permissions = { canWrite: true, canOverrideLock: false };
    await act(async () => {
      root.render(
        <SessionDetail session={described} onClose={vi.fn()} onUpdate={vi.fn()} onEdit={vi.fn()} />,
      );
    });
    expect(container.querySelector("[data-testid='drawer']")?.getAttribute("data-size")).toBe(
      "2xl",
    );
  });

  it("switches tabs and associates the panel with the selected tab", async () => {
    h.permissions = { canWrite: true, canOverrideLock: false };
    await act(async () => {
      root.render(
        <SessionDetail session={described} onClose={vi.fn()} onUpdate={vi.fn()} onEdit={vi.fn()} />,
      );
    });
    const facultyTab = Array.from(container.querySelectorAll('[role="tab"]')).find(
      (tab) => tab.textContent === "sessions.detail.tab.faculty",
    );
    await act(async () => (facultyTab as HTMLButtonElement | undefined)?.click());

    expect(container.querySelector('[role="tabpanel"]')?.getAttribute("aria-labelledby")).toBe(
      "session-detail-subtab-tab-faculty",
    );
  });

  it("keeps archived sessions inspectable with read-only tabs", async () => {
    h.permissions = { canWrite: true, canOverrideLock: false };
    await act(async () => {
      root.render(
        <SessionDetail session={archived} onClose={vi.fn()} onUpdate={vi.fn()} onEdit={vi.fn()} />,
      );
    });

    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(6);
    expect(container.querySelector('[data-testid="edit-session"]')).toBeNull();
    expect(h.tabCanWrite).toBe(false);
    expect(container.textContent).toContain("2024");
  });

  it("hides edit and nested editors for a completed session without override rights", async () => {
    h.permissions = { canWrite: true, canOverrideLock: false };
    await act(async () => {
      root.render(
        <SessionDetail session={completed} onClose={vi.fn()} onUpdate={vi.fn()} onEdit={vi.fn()} />,
      );
    });
    expect(container.querySelector("[data-testid='edit-session']")).toBeNull();
    expect(h.tabCanWrite).toBe(false);
  });

  it("keeps edit and nested editors for an override-capable user", async () => {
    h.permissions = { canWrite: true, canOverrideLock: true };
    await act(async () => {
      root.render(
        <SessionDetail session={completed} onClose={vi.fn()} onUpdate={vi.fn()} onEdit={vi.fn()} />,
      );
    });
    expect(container.querySelector("[data-testid='edit-session']")).not.toBeNull();
    expect(h.tabCanWrite).toBe(true);
  });
});
