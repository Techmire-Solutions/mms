import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, expect, it, vi, afterEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { GLOBAL_HOST_ENTRY_IDS } from "./ModuleHostScope";
import { AllModuleHostBridges } from "./testing/allModuleHostBridges";
import { TENANT_APP_ENTRIES } from "@/lib/routing/moduleRegistry";
import { findTenantAppEntry } from "@/lib/routing/appEntry";
import { MODULE_HOST_BRIDGE_LOADERS } from "./moduleHostBridgeLoaders";
import { useContactsHost } from "@mms/mod-contacts/frontend/tenant/host";
import { useFacultyHost } from "@mms/mod-faculty/frontend/tenant/host";
import { useFinanceHostValue } from "@mms/mod-billing/frontend/tenant/host";
import { useHasanatHost } from "@mms/mod-hasanat/frontend/tenant/host";
import { useMessagingHost } from "@mms/mod-messaging/frontend/tenant/host";
import { getStudentsHost } from "@mms/mod-students/frontend/tenant/host";
import { getSessionsHost } from "@mms/mod-sessions/frontend/tenant/host";
import { getEnrollmentsHost } from "@mms/mod-enrollments/frontend/tenant/host";
import { getAttendanceHost } from "@mms/mod-attendance/frontend/tenant/host";
import { getTasksHost } from "@mms/mod-tasks/frontend/tenant/host";
import { ErrorBoundary } from "@mms/fe-core/components/ErrorBoundary";
import { useEnrollmentsCollection as useSessionsEnrollmentsCollection } from "@mms/mod-sessions/frontend/tenant/host/enrollmentsCollection";
import { useEnrollmentsCollection as useAttendanceEnrollmentsCollection } from "@mms/mod-attendance/frontend/tenant/host/enrollmentsCollection";
import { useSessionsCollection as useAttendanceSessionsCollection } from "@mms/mod-attendance/frontend/tenant/host/sessionsCollection";
import { ReportChartCard as AttendanceReportChartCard } from "@mms/mod-attendance/frontend/tenant/host/ModuleReportsTier";
import { useSessionsCollection as useBillingSessionsCollection } from "@mms/mod-billing/frontend/tenant/host/sessionsCollection";
import { useSessionsCollection as useEnrollmentsSessionsCollection } from "@mms/mod-enrollments/frontend/tenant/host/sessionsCollection";
import { useSessionsCollection as useStudentsSessionsCollection } from "@mms/mod-students/frontend/tenant/host/sessionsCollection";
import { useEnrollmentsCollection as useStudentsEnrollmentsCollection } from "@mms/mod-students/frontend/tenant/host/enrollmentsCollection";
import { ReportChartCard as TasksReportChartCard } from "@mms/mod-tasks/frontend/tenant/host/ModuleReportsTier";
import { usePermissions } from "@/tenant/hooks/usePermissions";

vi.mock("@mms/fe-core/tenant", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/fe-core/tenant")>();
  return {
    ...actual,
    useTenant: () => ({
      subdomain: "test",
      workspace: { madrasaName: "Test", subdomain: "test", enabled: true },
      workspaceLoading: false,
    }),
  };
});

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key, dir: "ltr", language: "en" }),
  ensureDashboardEnglishModulePack: () => Promise.resolve(),
}));

vi.mock("@mms/fe-core/auth/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u1", role: "admin", workspaceSubdomain: "test" },
    isAuthenticated: true,
    authChecked: true,
  }),
  useOptionalAuth: () => null,
}));

function HostProbe() {
  const contacts = useContactsHost();
  const faculty = useFacultyHost();
  const finance = useFinanceHostValue();
  const hasanat = useHasanatHost();
  const messaging = useMessagingHost();
  const students = getStudentsHost();
  const sessions = getSessionsHost();
  const enrollments = getEnrollmentsHost();
  const attendance = getAttendanceHost();
  const tasks = getTasksHost();
  return (
    <div data-testid="probe">
      {[
        Boolean(contacts),
        Boolean(faculty),
        Boolean(finance),
        Boolean(hasanat),
        Boolean(messaging),
        Boolean(students),
        Boolean(sessions),
        Boolean(enrollments),
        attendance.usePermissions === usePermissions,
        tasks.usePermissions === usePermissions,
      ].every(Boolean)
        ? "ALL_HOSTS_READY"
        : "MISSING_HOST"}
    </div>
  );
}

const moduleEntries = TENANT_APP_ENTRIES.filter((entry) => entry.access.kind === "module");

describe("module host routing catalog", () => {
  it("gives every module-owned route a host bridge", () => {
    const missing = moduleEntries
      .filter((entry) => !MODULE_HOST_BRIDGE_LOADERS[entry.id])
      .map((entry) => entry.id);
    expect(missing).toEqual([]);
  });

  it("keeps the cross-module hosts global, and leaves Home/Settings bridge-free", () => {
    expect([...GLOBAL_HOST_ENTRY_IDS].sort()).toEqual(["contacts", "messaging"]);
    expect(MODULE_HOST_BRIDGE_LOADERS.home).toBeUndefined();
    expect(MODULE_HOST_BRIDGE_LOADERS.settings).toBeUndefined();
  });

  it("resolves every host bridge loader to a component", async () => {
    const loaders = Object.entries(MODULE_HOST_BRIDGE_LOADERS);
    // Every module route, plus the two `open` routes that still render module UI.
    expect(loaders.length).toBe(moduleEntries.length + 2);
    for (const [id, loader] of loaders) {
      const mod = await loader();
      expect(typeof mod.default, id).toBe("function");
    }
  });

  it("maps nested paths to the owning module entry", () => {
    expect(findTenantAppEntry("/")?.id).toBe("home");
    expect(findTenantAppEntry("/faculty")?.id).toBe("faculty");
    expect(findTenantAppEntry("/faculty/teacher/42")?.id).toBe("faculty");
    expect(findTenantAppEntry("/enrollments")?.id).toBe("enrollments");
    expect(findTenantAppEntry("/profile")?.id).toBe("profile");
    expect(findTenantAppEntry("/known/nowhere")).toBeUndefined();
  });
});

describe("ModuleHostScope bridge composition", () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root!.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it("mounts all 10 vertical module hosts so child pages resolve every host context and singleton", () => {
    const qc = new QueryClient();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root!.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <AllModuleHostBridges>
              <HostProbe />
            </AllModuleHostBridges>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    expect(container.textContent).toContain("ALL_HOSTS_READY");
  });

  it("given mounted host bridges, should delegate collection shims to arrays and report cards to host components when rendered", async () => {
    // Arrange
    function CollectionAndReportProbe() {
      const sessionsEnrollments = useSessionsEnrollmentsCollection({
        enabled: false,
        sessionId: "s-1",
      });
      const attendanceEnrollments = useAttendanceEnrollmentsCollection({ enabled: false });
      const attendanceSessions = useAttendanceSessionsCollection({ enabled: false });
      const billingSessions = useBillingSessionsCollection({ enabled: false });
      const enrollmentsSessions = useEnrollmentsSessionsCollection({ enabled: false });
      const studentsSessions = useStudentsSessionsCollection({ enabled: false });
      const studentsEnrollments = useStudentsEnrollmentsCollection({ enabled: false });
      const allArrays = [
        sessionsEnrollments,
        attendanceEnrollments,
        attendanceSessions,
        billingSessions,
        enrollmentsSessions,
        studentsSessions,
        studentsEnrollments,
      ].every((collection) => Array.isArray(collection));

      return (
        <div>
          <span>{allArrays ? "COLLECTIONS_ARE_ARRAYS" : "BROKEN_COLLECTION_SHIM"}</span>
          <AttendanceReportChartCard title="Attendance Chart Title">
            <span>attendance-body</span>
          </AttendanceReportChartCard>
          <TasksReportChartCard title="Tasks Chart Title">
            <span>tasks-body</span>
          </TasksReportChartCard>
        </div>
      );
    }

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    // Act — the report bindings are lazy (they load only for Reports tabs), so
    // let their chunks resolve before asserting the host-wired chart titles.
    await act(async () => {
      root!.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <AllModuleHostBridges>
              <CollectionAndReportProbe />
            </AllModuleHostBridges>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });

    // Assert
    expect(container.textContent).toContain("COLLECTIONS_ARE_ARRAYS");
    await vi.waitFor(
      () => {
        expect(container!.textContent).toContain("Attendance Chart Title");
        expect(container!.textContent).toContain("Tasks Chart Title");
      },
      { timeout: 10_000 },
    );
  });

  it("evaluates module imports cleanly under production mode before host bridges render", async () => {
    vi.resetModules();
    vi.stubEnv("MODE", "production");
    try {
      await expect(import("./ModuleHostScope")).resolves.toHaveProperty("ModuleHostScope");
      await expect(import("@mms/mod-attendance/frontend/tenant")).resolves.toHaveProperty(
        "AttendancePage",
      );
      await expect(
        import("@mms/mod-attendance/frontend/tenant/hooks/index"),
      ).resolves.toHaveProperty("useAttendancePageController");
      await expect(import("@mms/mod-tasks/frontend/tenant")).resolves.toHaveProperty("TasksPage");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("renders TasksPage and AttendancePage under the host bridges without hitting ErrorBoundary", async () => {
    const [{ TasksPage }, { AttendancePage }] = await Promise.all([
      import("@mms/mod-tasks/frontend/tenant"),
      import("@mms/mod-attendance/frontend/tenant"),
    ]);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root!.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <AllModuleHostBridges>
              <TasksPage />
              <AttendancePage />
            </AllModuleHostBridges>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });

    expect(container.textContent).not.toContain("Something went wrong");
    expect(container.textContent).not.toContain("Application error");
    expect(container.querySelectorAll("h1").length).toBeGreaterThanOrEqual(2);
  });

  it("wires all newly extracted module hosts under production mode without hitting ErrorBoundary", async () => {
    vi.stubEnv("MODE", "production");
    try {
      const [
        { AllModuleHostBridges: FreshBridges },
        { AnalyticsHostScope: FreshAnalyticsScope },
        { getAccountingHost: getFreshAccountingHost },
        { getAnalyticsHost: getFreshAnalyticsHost },
        { usePermissions: freshUsePermissions },
      ] = await Promise.all([
        import("./testing/allModuleHostBridges"),
        import("./AnalyticsHostScope"),
        import("@mms/mod-accounting/frontend/tenant/host"),
        import("@mms/mod-analytics/frontend/tenant/host"),
        import("@/tenant/hooks/usePermissions"),
      ]);
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
      container = document.createElement("div");
      document.body.appendChild(container);
      root = createRoot(container);

      await act(async () => {
        root!.render(
          <QueryClientProvider client={qc}>
            <MemoryRouter>
              <FreshBridges>{null}</FreshBridges>
            </MemoryRouter>
          </QueryClientProvider>,
        );
      });

      const [
        { DashboardPage },
        { default: AccountingPage },
        { ExaminationsPage },
        { ObligationsPage },
        { QuestionBankPage },
        { WorkshopsPage },
        { UsersPage },
        { NotificationsPage },
      ] = await Promise.all([
        import("@mms/mod-analytics/frontend/tenant"),
        import("@mms/mod-accounting/frontend/tenant/AccountingPage"),
        import("@mms/mod-examinations/frontend/tenant"),
        import("@mms/mod-obligations/frontend/tenant"),
        import("@mms/mod-question-bank/frontend/tenant"),
        import("@mms/mod-workshops/frontend/tenant"),
        import("@mms/mod-iam/frontend/tenant"),
        import("@mms/mod-notifications/frontend/tenant"),
      ]);

      await act(async () => {
        root!.render(
          <ErrorBoundary fallback={<div>PROD_HOST_ERROR_BOUNDARY</div>}>
            <QueryClientProvider client={qc}>
              <MemoryRouter>
                <FreshBridges>
                  <FreshAnalyticsScope>
                    <DashboardPage />
                  </FreshAnalyticsScope>
                  <AccountingPage />
                  <ExaminationsPage />
                  <ObligationsPage />
                  <QuestionBankPage />
                  <WorkshopsPage />
                  <UsersPage />
                  <NotificationsPage />
                </FreshBridges>
              </MemoryRouter>
            </QueryClientProvider>
          </ErrorBoundary>,
        );
      });

      expect(getFreshAccountingHost().usePermissions).toBe(freshUsePermissions);
      expect(getFreshAnalyticsHost().useCurrency).toBeTypeOf("function");
      expect(container.textContent).not.toContain("PROD_HOST_ERROR_BOUNDARY");
      expect(container.querySelectorAll("h1").length).toBeGreaterThanOrEqual(6);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("mounts the sessions host for the examinations route so the shared catalog picker resolves", async () => {
    vi.resetModules();
    vi.stubEnv("MODE", "production");
    try {
      const [{ ExaminationsHostBridge }, sessionsHost] = await Promise.all([
        import("./ExaminationsHostProvider"),
        import("@mms/mod-sessions/frontend/tenant/host"),
      ]);
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
      container = document.createElement("div");
      document.body.appendChild(container);
      root = createRoot(container);

      function SessionsHostProbe() {
        let ready = false;
        try {
          ready = Boolean(sessionsHost.getSessionsHost());
        } catch {
          ready = false;
        }
        return <div>{ready ? "SESSIONS_HOST_READY" : "SESSIONS_HOST_MISSING"}</div>;
      }

      await act(async () => {
        root!.render(
          <QueryClientProvider client={qc}>
            <MemoryRouter>
              <ExaminationsHostBridge>
                <SessionsHostProbe />
              </ExaminationsHostBridge>
            </MemoryRouter>
          </QueryClientProvider>,
        );
      });

      expect(container.textContent).toContain("SESSIONS_HOST_READY");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
