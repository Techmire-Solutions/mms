import { describe, expect, it } from "vitest";
import {
  ACCOUNTING_MODULE_MANIFEST,
  CONTACTS_MODULE_MANIFEST,
  STUDENTS_MODULE_MANIFEST,
  type Permission,
} from "@mms/contracts";
import type { CustomWidget } from "@mms/mod-analytics/frontend/tenant/lib/pinnedWidgetTypes";
import { resolveDashboardMetricSources } from "./dashboardMetricSources";

const allowAll = () => true;

function widget(overrides: Partial<CustomWidget>): CustomWidget {
  return {
    id: "w-1",
    title: "Widget",
    category: "contacts",
    collection: "contacts",
    widgetType: "chart",
    operation: "count",
    color: "emerald",
    isPinnedToDashboard: true,
    role: "admin",
    ...overrides,
  } as CustomWidget;
}

describe("resolveDashboardMetricSources", () => {
  it("loads a collection metric only when its widget is visible and the module is enabled", () => {
    const sources = resolveDashboardMetricSources({
      widgets: [widget({ collection: "contacts" })],
      dashboardRole: "admin",
      enabledModules: {},
      can: allowAll,
    });
    expect(sources.contacts).toBe(true);
  });

  it("never loads a disabled module even when the role has the permission", () => {
    const sources = resolveDashboardMetricSources({
      widgets: [widget({ collection: "contacts" })],
      dashboardRole: "admin",
      enabledModules: { contacts: false },
      can: allowAll,
    });
    expect(sources.contacts).toBe(false);
  });

  it("never loads a module whose read permission the caller lacks", () => {
    const denyContacts = (permission: Permission) =>
      permission !== CONTACTS_MODULE_MANIFEST.permissions.read;
    const sources = resolveDashboardMetricSources({
      widgets: [widget({ collection: "contacts" })],
      dashboardRole: "accountant",
      enabledModules: {},
      can: denyContacts,
    });
    expect(sources.contacts).toBe(false);
  });

  it("gives the admin shell its student banner metric even without a student widget", () => {
    const sources = resolveDashboardMetricSources({
      widgets: [],
      dashboardRole: "admin",
      enabledModules: {},
      can: allowAll,
    });
    expect(sources.students).toBe(true);
    expect(sources.contacts).toBe(false);
  });

  it("resolves the accounting source from an accounting-tagged widget", () => {
    const accountingWidget = widget({
      category: ACCOUNTING_MODULE_MANIFEST.moduleId,
      collection: "finance_invoices",
    });

    expect(
      resolveDashboardMetricSources({
        widgets: [accountingWidget],
        dashboardRole: "accountant",
        enabledModules: {},
        can: allowAll,
      }).accounting,
    ).toBe(true);

    expect(
      resolveDashboardMetricSources({
        widgets: [accountingWidget],
        dashboardRole: "accountant",
        enabledModules: { accounting: false },
        can: allowAll,
      }).accounting,
    ).toBe(false);
  });

  it("splits seeded KPI cards out of the per-collection aggregate requests", () => {
    const sources = resolveDashboardMetricSources({
      widgets: [
        widget({
          id: "def-card-admin-students",
          widgetType: "card",
          collection: "students",
          role: "admin",
        }),
        widget({ id: "custom-chart", widgetType: "chart", collection: "students" }),
      ],
      dashboardRole: "admin",
      enabledModules: {},
      can: allowAll,
    });

    expect(sources.collectionWidgets.students.map((w: any) => w.id)).toEqual(["custom-chart"]);
  });

  it("treats a missing permission check as permitted (backend still enforces)", () => {
    const sources = resolveDashboardMetricSources({
      widgets: [widget({ collection: "contacts" })],
      dashboardRole: "admin",
      enabledModules: {},
      can: undefined,
    });
    expect(sources.contacts).toBe(true);
    expect(STUDENTS_MODULE_MANIFEST.permissions.read).toBe("students.read");
  });

  it("gives the faculty shell sessions + attendance even without widgets", () => {
    const sources = resolveDashboardMetricSources({
      widgets: [],
      dashboardRole: "faculty",
      enabledModules: {},
      can: allowAll,
    });
    expect(sources.sessions).toBe(true);
    expect(sources.attendance).toBe(true);
    expect(sources.finance).toBe(false);
  });

  it("gives the accountant shell finance + attendance even without widgets", () => {
    const sources = resolveDashboardMetricSources({
      widgets: [],
      dashboardRole: "accountant",
      enabledModules: {},
      can: allowAll,
    });
    expect(sources.finance).toBe(true);
    expect(sources.attendance).toBe(true);
    expect(sources.sessions).toBe(false);
  });

  it("loads hasanat only when a hasanat-distribution widget is active", () => {
    expect(
      resolveDashboardMetricSources({
        widgets: [],
        dashboardRole: "admin",
        enabledModules: {},
        can: allowAll,
      }).hasanat,
    ).toBe(false);

    expect(
      resolveDashboardMetricSources({
        widgets: [widget({ collection: "hasanat_distributions" })],
        dashboardRole: "admin",
        enabledModules: {},
        can: allowAll,
      }).hasanat,
    ).toBe(true);
  });

  it("loads question-bank only when a questions/tests/results widget is active", () => {
    expect(
      resolveDashboardMetricSources({
        widgets: [widget({ collection: "tests" })],
        dashboardRole: "admin",
        enabledModules: {},
        can: allowAll,
      }).questionBank,
    ).toBe(true);
  });
});
