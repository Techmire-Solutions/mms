import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ActivityLogDetailDrawer } from "@/platform/features/activity-logs/components/ActivityLogDetailDrawer";
import type { PlatformActivityLogItem } from "@/platform/features/activity-logs/hooks/usePlatformActivityLogs";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (k: string) => k,
  }),
}));

vi.mock("@mms/fe-core/components/DetailDrawerShell", () => ({
  DetailDrawerShell: ({
    open,
    title,
    subtitle,
    children,
  }: {
    open?: boolean;
    title?: React.ReactNode;
    subtitle?: React.ReactNode;
    children?: React.ReactNode;
  }) =>
    open ? (
      <div data-testid="detail-drawer">
        <h2>{title}</h2>
        <h3>{subtitle}</h3>
        {children}
      </div>
    ) : null,
}));

vi.mock("@mms/ui/app/SubTabBar", () => ({
  SubTabBar: ({ tabs }: { tabs: { key: string; label: string }[] }) => (
    <div data-testid="sub-tab-bar">
      {tabs.map((tab) => (
        <span key={tab.key}>{tab.label}</span>
      ))}
    </div>
  ),
}));

vi.mock("@mms/ui", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    CopyButton: ({ text, label }: { text: string; label?: string }) => (
      <button data-testid="copy-btn" data-text={text}>
        {label}
      </button>
    ),
  };
});

describe("ActivityLogDetailDrawer", () => {
  const mockLog: PlatformActivityLogItem = {
    id: "log-123",
    userId: "u-1",
    userEmail: "admin@platform.local",
    action: "update_workspace_modules",
    targetResource: "workspace",
    targetId: "demo",
    ipAddress: "127.0.0.1",
    metadataMessage: "modules=[students,accounting]",
    createdAt: "2026-01-01T00:00:00Z",
  };

  it("renders the drawer with event metadata, json tabs, and copy action", () => {
    const html = renderToStaticMarkup(<ActivityLogDetailDrawer log={mockLog} onClose={vi.fn()} />);

    expect(html).toContain('data-testid="detail-drawer"');
    expect(html).toContain("platform.logs.inspectJson");
    expect(html).toContain("platform.logs.viewFullEvent");
    expect(html).toContain("platform.logs.viewPayload");
    expect(html).toContain("log-123");
    expect(html).toContain("127.0.0.1");
  });

  it("returns null when log is null", () => {
    const html = renderToStaticMarkup(<ActivityLogDetailDrawer log={null} onClose={vi.fn()} />);

    expect(html).toBe("");
  });
});
