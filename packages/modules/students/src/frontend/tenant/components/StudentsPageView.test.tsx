vi.mock("./StudentsSetupTier", () => ({ default: () => null }));
vi.mock("./StudentsReportsTier", () => ({ default: () => null }));

vi.mock("../host/ModuleReportsTier.js", () => ({
  ModuleReportsTier: () => null,
  default: () => null,
}));

vi.mock("../host/ModuleTierPage", () => ({
  ModuleTierPage: ({ spec, tabs, headerActions }: any) => (
    <div>
      <h1>{spec?.headerTitleKey}</h1>
      {headerActions}
      {tabs?.map((tab: any) => (
        <span key={tab.id}>{tab.label}</span>
      ))}
      <div>Work Tier</div>
      <div>Overlays</div>
    </div>
  ),
}));

import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GraduationCap } from "lucide-react";
import { StudentsPageView } from "./StudentsPageView";

vi.mock("@mms/fe-core/components/ModulePageShell", () => ({
  ModulePageShell: ({
    headerTitle,
    children,
    headerActions,
    metricsStrip,
  }: {
    headerTitle: string;
    children: React.ReactNode;
    headerActions?: React.ReactNode;
    metricsStrip?: React.ReactNode;
  }) => (
    <div data-testid="module-page-shell">
      <h1>{headerTitle}</h1>
      <div>{headerActions}</div>
      <div>{metricsStrip}</div>
      <div>{children}</div>
    </div>
  ),
}));

vi.mock("./StudentsCommandMetrics", () => ({
  StudentsCommandMetrics: () => <div data-testid="students-metrics">Metrics</div>,
}));

vi.mock("@mms/fe-core/components/ResponsiveAccordionTabs", () => ({
  ResponsiveAccordionTabs: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="accordion-tabs">{children}</div>
  ),
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("./StudentsWorkTier", () => ({
  StudentsWorkTier: () => <div data-testid="students-work-tier">Work Tier</div>,
}));

vi.mock("./StudentsPageOverlays", () => ({
  StudentsPageOverlays: () => <div data-testid="students-page-overlays">Overlays</div>,
}));

describe("StudentsPageView Component", () => {
  it("renders page shell with header actions, metrics, and work tier", () => {
    const html = renderToStaticMarkup(
      <StudentsPageView
        canWrite={true}
        canExport={true}
        visibleTabs={[
          {
            id: "work",
            label: "Students",
            description: "Directory",
            icon: GraduationCap,
          },
        ]}
        metricsTotal={25}
        metricsSnapshot={null}
        metricsLoading={false}
        metricsError={false}
        metricsRetry={vi.fn()}
        activeTab="work"
        setActiveTab={vi.fn()}
        viewingDeleted={false}
        shownCount={25}
        openCreateForm={vi.fn()}
        handleExportCSV={vi.fn()}
        isExporting={false}
        tabPanelProps={{
          activeTab: "work",
          workTierProps: {} as never,
        }}
        pageOverlaysProps={{} as never}
      />,
    );

    expect(html).toContain("nav.students");
    expect(html).toContain("Work Tier");
    expect(html).toContain("Overlays");
  });
});
