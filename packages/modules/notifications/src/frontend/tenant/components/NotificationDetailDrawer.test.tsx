import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { TenantNotification } from "../lib/notificationsTypes";
import { NotificationDetailDrawer } from "./NotificationDetailDrawer";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@mms/fe-core/components/DetailDrawerShell", () => ({
  DetailDrawerShell: ({
    open,
    title,
    subtitle,
    badge,
    footer,
    children,
  }: {
    open?: boolean;
    title?: React.ReactNode;
    subtitle?: React.ReactNode;
    badge?: React.ReactNode;
    footer?: React.ReactNode;
    children?: React.ReactNode;
  }) =>
    open ? (
      <div data-testid="detail-drawer">
        <h2>{title}</h2>
        <h3>{subtitle}</h3>
        {badge}
        <div>{children}</div>
        <div data-testid="drawer-footer">{footer}</div>
      </div>
    ) : null,
}));

function buildNotification(overrides: Partial<TenantNotification> = {}): TenantNotification {
  return {
    id: "low-attendance",
    type: "attendance",
    title: "Low attendance today",
    desc: "Present rate is 0% — below the 75% target.",
    time: "Today",
    urgent: true,
    read: false,
    target: { kind: "attendanceDay", date: "2026-11-22" },
    ...overrides,
  };
}

describe("NotificationDetailDrawer", () => {
  it("returns null when notification is null", () => {
    const html = renderToStaticMarkup(
      <NotificationDetailDrawer notification={null} onClose={vi.fn()} />,
    );
    expect(html).toBe("");
  });

  it("renders title, description, time, urgent badge and the open action", () => {
    const onOpenTarget = vi.fn();
    const html = renderToStaticMarkup(
      <NotificationDetailDrawer
        notification={buildNotification()}
        onClose={vi.fn()}
        onOpenTarget={onOpenTarget}
      />,
    );

    expect(html).toContain("Low attendance today");
    expect(html).toContain("Present rate is 0%");
    expect(html).toContain("Today");
    expect(html).toContain("notifications.urgentLabel");
    expect(html).toContain("notifications.openTarget");
  });

  it("hides the open action when the notification has no target", () => {
    const html = renderToStaticMarkup(
      <NotificationDetailDrawer
        notification={buildNotification({ target: undefined, urgent: false })}
        onClose={vi.fn()}
        onOpenTarget={vi.fn()}
      />,
    );

    expect(html).not.toContain("notifications.openTarget");
    expect(html).not.toContain("notifications.urgentLabel");
  });
});
