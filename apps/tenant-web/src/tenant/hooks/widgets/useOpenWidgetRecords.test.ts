import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveFacultyStatusRoles } from "@mms/contracts";
import { ROUTES } from "@mms/fe-core/config/routes";
import {
  openWidgetRecords,
  useOpenWidgetRecords,
  type WidgetRecordsSource,
} from "./useOpenWidgetRecords";

const open = (widget: WidgetRecordsSource) => {
  const navigate = vi.fn();
  return { handled: openWidgetRecords(widget, navigate), navigate };
};
const pending = (module: string): unknown =>
  JSON.parse(sessionStorage.getItem(`mms_${module}_work_drilldown`) ?? "null");
const byStatus = (collection: string, filterValue: string): WidgetRecordsSource => ({
  collection,
  filterField: "status",
  filterOperator: "equals",
  filterValue,
});

describe("openWidgetRecords", () => {
  beforeEach(() => sessionStorage.clear());

  it("opens the Students directory on the status the Active Students widget counts", () => {
    const { handled, navigate } = open(byStatus("students", "active"));

    expect(handled).toBe(true);
    expect(navigate).toHaveBeenCalledWith(ROUTES.students);
    expect(pending("students")).toEqual({ status: "active" });
  });

  it("carries a gender filter and ignores filters the directory cannot reproduce", () => {
    open({ collection: "students", filterField: "gender", filterValue: "female" });
    expect(pending("students")).toEqual({ gender: "female" });

    open({ ...byStatus("students", "act"), filterOperator: "contains" });
    expect(pending("students")).toEqual({});
  });

  it.each([
    [byStatus("sessions", "active"), "sessions", ROUTES.sessions, { status: "active" }],
    [byStatus("faculty", "active"), "faculty", ROUTES.faculty, { quickFilter: "active" }],
    [
      byStatus("enrollments", "active"),
      "enrollments",
      ROUTES.enrollments,
      { subTab: "directory", status: "active" },
    ],
    [
      { collection: "contacts", filterField: "gender", filterValue: "male" },
      "contacts",
      ROUTES.contacts,
      { gender: "male" },
    ],
  ])("routes %o to its Work directory", (widget, module, route, filter) => {
    const { handled, navigate } = open(widget);

    expect(handled).toBe(true);
    expect(navigate).toHaveBeenCalledWith(route);
    expect(pending(module)).toEqual(filter);
  });

  it("leaves row-backed collections to the drill-down drawer", () => {
    const { handled, navigate } = open(byStatus("finance_invoices", "unpaid"));

    expect(handled).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("maps every faculty status to its quick filter and drops unknown ones", () => {
    const roles = resolveFacultyStatusRoles();

    open(byStatus("faculty", roles.inactive));
    expect(pending("faculty")).toEqual({ quickFilter: "inactive" });
    open(byStatus("faculty", roles.onLeave));
    expect(pending("faculty")).toEqual({ quickFilter: "onLeave" });
    open(byStatus("faculty", "no-such-status"));
    expect(pending("faculty")).toEqual({});
  });

  it("navigates through the app router when used as a hook", () => {
    let openRecords: ReturnType<typeof useOpenWidgetRecords> = () => false;
    let path = "";
    function Probe() {
      openRecords = useOpenWidgetRecords();
      path = useLocation().pathname;
      return null;
    }
    const root = createRoot(document.createElement("div"));
    act(() => root.render(createElement(MemoryRouter, null, createElement(Probe))));

    act(() => {
      openRecords(byStatus("students", "active"));
    });

    expect(path).toBe(ROUTES.students);
    act(() => root.unmount());
  });
});
