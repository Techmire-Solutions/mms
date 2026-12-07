import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  can: vi.fn<(permission: string) => boolean>(() => true),
  useDashboardSummaryQuery: vi.fn((..._args: unknown[]) => ({ summary: undefined })),
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/useCurrency", () => ({
  useFinanceCurrency: () => ({ formatCurrency: (value: number) => String(value) }),
}));
vi.mock("@/tenant/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: mocks.can }),
}));
vi.mock("@/tenant/hooks/collections/dashboard", () => ({
  useDashboardPreferencesQuery: () => ({
    data: { lowAttendanceThreshold: 75, urgentAttendanceThreshold: 60 },
  }),
}));
vi.mock(
  "@mms/mod-analytics/frontend/tenant/features/dashboard/hooks/useDashboardSummaryQuery",
  () => ({ useDashboardSummaryQuery: mocks.useDashboardSummaryQuery }),
);
vi.mock("@/lib/buildDashboardNotifications", () => ({
  buildDashboardNotifications: () => [],
}));
vi.mock("@/tenant/hooks/notifications/useNotificationReadState", () => ({
  useNotificationReadState: () => ({
    isRead: () => false,
    markRead: vi.fn(),
    markAllRead: vi.fn(),
  }),
}));
vi.mock("@/tenant/hooks/notifications/useStoredNotifications", () => ({
  useStoredNotifications: () => ({ items: [], markRead: vi.fn(), markAllRead: vi.fn() }),
}));

import { useTenantNotifications } from "./useTenantNotifications";

function renderHook(hook: () => ReturnType<typeof useTenantNotifications>) {
  let result!: ReturnType<typeof useTenantNotifications>;
  function TestComponent() {
    result = hook();
    return null;
  }
  const div = document.createElement("div");
  const root = createRoot(div);
  act(() => {
    root.render(<TestComponent />);
  });
  return { result, unmount: () => act(() => root.unmount()) };
}

describe("useTenantNotifications", () => {
  it("requests only the three summary sections the bell consumes, without polling", () => {
    // Regression: the shell used to mount the full 10-section dashboard aggregate
    // (plus per-module metric fallbacks that 403'd for disabled modules) on every
    // page, and re-polled it every 60s.
    const { unmount } = renderHook(useTenantNotifications);

    expect(mocks.useDashboardSummaryQuery).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      { sections: ["students", "finance", "attendance"], refetchInterval: 0 },
    );
    unmount();
  });
});
