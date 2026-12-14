import React, { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot, type Root } from "react-dom/client";
import { SessionSchema } from "@mms/contracts";
import { SessionLifecycleBar } from "./SessionLifecycleBar";
import { SessionActivityTab } from "./tabs/SessionActivityTab";

const activity = vi.hoisted(() => ({
  data: [] as {
    on: string;
    kind: string;
    title: string;
    detail: string | null;
    actor: string | null;
  }[],
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string, vars?: Record<string, unknown>) =>
      vars?.term ? `${key}:${String(vars.term)}` : key,
  }),
}));
vi.mock("../host/useAcademicTerms", () => ({
  useAcademicTerms: () => ({
    session: { singular: "Academic Year", plural: "Academic Years" },
  }),
}));
vi.mock("../host/enrollmentsCollection", () => ({
  useEnrollmentsCollection: () => [{ studentId: "s1" }],
}));
vi.mock("../host/NotifyGuardiansButton", () => ({
  NotifyGuardiansButton: ({ label }: { label: string }) => <span>{label}</span>,
}));
vi.mock("@mms/fe-core/components/FormModal", () => ({
  FormModal: ({
    open,
    children,
    onSave,
    saveLabel,
    saveDisabled,
  }: {
    open: boolean;
    children: React.ReactNode;
    onSave: () => void;
    saveLabel: string;
    saveDisabled?: boolean;
  }) =>
    open ? (
      <div>
        {children}
        <button data-save disabled={saveDisabled} onClick={onSave}>
          {saveLabel}
        </button>
      </div>
    ) : null,
}));
const lifecycle = vi.hoisted(() => ({ cancel: vi.fn(), postpone: vi.fn() }));
vi.mock("../hooks/useSessionLifecycleOps", () => ({
  useSessionLifecycleActions: () => ({
    cancel: lifecycle.cancel,
    postpone: lifecycle.postpone,
    isPending: false,
  }),
  useSessionActivity: () => ({ data: activity.data, isError: false, isLoading: false }),
}));

vi.mock("../hooks/useSessionRollover", () => ({
  useSessionRolloverRuns: () => ({ data: [{ status: "running" }] }),
}));
vi.mock("./SessionRolloverModal", () => ({ SessionRolloverModal: () => null }));

const session = (status: string) => SessionSchema.parse({ id: "s", name: "Hifz", status });

describe("SessionLifecycleBar", () => {
  it("given an open session, should offer postpone and cancel", () => {
    // Act
    const html = renderToStaticMarkup(<SessionLifecycleBar session={session("open")} />);

    // Assert
    expect(html).toContain("sessions.lifecycleOps.postpone");
    expect(html).toContain("sessions.lifecycleOps.cancel:Academic Year");
  });

  it("given a started session, should offer cancel but not postpone", () => {
    // Act
    const html = renderToStaticMarkup(<SessionLifecycleBar session={session("in_progress")} />);

    // Assert
    expect(html).not.toContain("sessions.lifecycleOps.postpone");
    expect(html).toContain("sessions.lifecycleOps.cancel");
  });

  it("given a session with a running rollover, should offer rollover and show the run status", () => {
    // Act
    const html = renderToStaticMarkup(<SessionLifecycleBar session={session("completed")} />);

    // Assert
    expect(html).toContain("sessions.rollover.action");
    expect(html).toContain("sessions.rollover.run.running");
  });

  it("given a cancelled session, should offer only the guardian notice", () => {
    // Act
    const html = renderToStaticMarkup(<SessionLifecycleBar session={session("cancelled")} />);

    // Assert
    expect(html).toContain("sessions.lifecycleOps.notifyGuardians");
    expect(html).not.toContain("sessions.lifecycleOps.cancel<");
  });
});

describe("SessionLifecycleBar validation", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    lifecycle.postpone.mockClear();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("requires a reason before postponing", async () => {
    await act(async () => {
      root.render(<SessionLifecycleBar session={session("open")} />);
    });
    const postponeButton = [...document.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("sessions.lifecycleOps.postpone"),
    );
    await act(async () => postponeButton?.click());
    const save = document.querySelector("[data-save]");
    await act(async () => (save as HTMLButtonElement | null)?.click());

    expect(lifecycle.postpone).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("enrollments.ops.reasonRequired");
  });
});

describe("SessionActivityTab", () => {
  it("given activity, should label known kinds and fall back to the raw kind", () => {
    // Arrange
    activity.data = [
      {
        on: "2026-03-01",
        kind: "transferred",
        title: "Ali",
        detail: "Evening batch",
        actor: "Admin",
      },
      { on: "2026-02-01", kind: "something_new", title: "X", detail: null, actor: null },
    ];

    // Act
    const html = renderToStaticMarkup(<SessionActivityTab session={session("in_progress")} />);

    // Assert
    expect(html).toContain("sessions.activity.kind.transferred");
    expect(html).toContain("Evening batch");
    expect(html).toContain("something_new");
  });

  it("given no activity, should show the empty state", () => {
    // Arrange
    activity.data = [];

    // Act
    const html = renderToStaticMarkup(<SessionActivityTab session={session("open")} />);

    // Assert
    expect(html).toContain("sessions.activity.empty");
  });
});
