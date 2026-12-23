import { describe, expect, it } from "vitest";
import { getAnalyticsHost } from "@mms/mod-analytics/frontend/tenant/host";
import { useOpenWidgetRecords } from "@/tenant/hooks/widgets/useOpenWidgetRecords";
import { installAnalyticsReportBindings } from "./analyticsReportBindings";

describe("installAnalyticsReportBindings", () => {
  // An unbound report lib is a silent no-op, which is how widget clicks went dead.
  it("binds the widget click handler the analytics module calls", () => {
    installAnalyticsReportBindings();

    expect(getAnalyticsHost().reportLibs.useOpenWidgetRecords).toBe(useOpenWidgetRecords);
  });
});
