import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  visibleCards: [] as unknown[],
  statItems: [] as unknown[],
  customWidgets: [] as unknown[],
  aggregateWidgets: [] as unknown[],
  isConfigReady: true,
  isDesktop: false,
  showAllMetrics: false,
  reducedMotion: false,
  widgetTierObserver: null as { rootMargin?: string; threshold?: number } | null,
}));

vi.mock("./hooks/useDashboardPageController", () => ({
  useDashboardPageController: () => ({
    t: (key: string) => key,
    can: () => false,
    dashboardRole: "admin",
    canCustomize: false,
    isEditMode: false,
    setIsEditMode: vi.fn(),
    customWidgets: state.customWidgets,
    disabledCardIds: [],
    lowAttendanceThreshold: 75,
    urgentAttendanceThreshold: 60,
    handleUpdateThreshold: vi.fn(),
    handleReorderWidgets: vi.fn(),
    toggleCardVisibility: vi.fn(),
    handleResetCards: vi.fn(),
    isLoading: false,
    isWidgetBuilderOpen: false,
    editingWidget: null,
    widgetBuilderType: "card",
    closeBuilder: vi.fn(),
    handleSaveWidget: vi.fn(),
    handleEditWidget: vi.fn(),
    handleEditCustomCard: vi.fn(),
    handleDeleteWidget: vi.fn(),
    handleUnpinWidget: vi.fn(),
    toggleWidgetPin: vi.fn(),
    openWidgetBuilder: vi.fn(),
    activeCustomCardIds: [],
    dashboardMetricCards: [],
    selectedDashboardCardCount: 0,
    visibleDashboardMetricCards: state.visibleCards,
    visiblePinnedWidgets: [],
    pinnedDashboardWidgetCount: 0,
    notifications: [],
    activeSessionsCount: 0,
    studentMetricsActive: 0,
    hasOverdueObligations: false,
    isConfigReady: state.isConfigReady,
    summaryError: false,
    retrySummary: vi.fn(),
  }),
}));

vi.mock("./hooks/useDashboardSnapshotPrintState", () => ({
  useDashboardSnapshotPrintState: () => ({
    showAllMetrics: state.showAllMetrics,
    showInsights: false,
    setShowAllMetrics: vi.fn(),
    setShowInsights: vi.fn(),
    printSnapshot: vi.fn(),
  }),
}));

vi.mock("@mms/fe-core/hooks/useMediaQuery", () => ({
  useMediaQuery: () => state.isDesktop,
}));

vi.mock("@mms/fe-core/tenant", () => ({
  useReducedMotion: () => state.reducedMotion,
  MEDIA_LG_UP: "(min-width: 1024px)",
}));

vi.mock("../../host/collections", () => ({
  useBranding: () => ({ id: "demo" }),
}));

vi.mock("./components/StatisticsGrid", () => ({
  StatisticsGrid: ({ statItems }: { statItems: unknown[] }) => {
    state.statItems = statItems;
    return <div data-testid="statistics-grid" data-count={statItems.length} />;
  },
}));

vi.mock("./components/WelcomeBanner", () => ({ WelcomeBanner: () => <div data-welcome /> }));
vi.mock("./components/SetupIncompleteCallout", () => ({
  SetupIncompleteCallout: () => <div data-setup />,
}));
// The page code-splits these two panels, so the mock must expose a `default`
// (what `React.lazy` reads) as well as the named export.
vi.mock("./components/DashboardRolePanel", () => {
  const DashboardRolePanel = () => <div data-role-panel />;
  return { DashboardRolePanel, default: DashboardRolePanel };
});
vi.mock("./components/DashboardInsightsToggle", () => ({
  DashboardInsightsToggle: () => <div data-insights-toggle />,
}));
vi.mock("./components/DashboardCustomizePanel", () => {
  const DashboardCustomizePanel = () => <div data-customize-panel />;
  return { DashboardCustomizePanel, default: DashboardCustomizePanel };
});
vi.mock("./components/DashboardMetricsAlert", () => ({
  DashboardMetricsAlert: () => <div data-metrics-alert />,
}));

vi.mock("../../host/reportLibs", () => ({
  DashboardWidgets: ({ aggregateWidgets = [] }: { aggregateWidgets?: unknown[] }) => {
    state.aggregateWidgets = aggregateWidgets;
    return <div data-widgets data-aggregate-count={aggregateWidgets.length} />;
  },
}));

vi.mock("@mms/ui/app/LazyDeferredView", () => ({
  LazyDeferredView: ({
    children,
    rootMargin,
    threshold,
  }: {
    children?: React.ReactNode;
    rootMargin?: string;
    threshold?: number;
  }) => {
    state.widgetTierObserver ??= { rootMargin, threshold };
    return <>{children}</>;
  },
}));

vi.mock("@mms/fe-core/components/ErrorBoundary", () => ({
  ErrorBoundary: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@mms/fe-core/components/ModulePageShell", () => ({
  ModulePageShell: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@mms/ui", () => ({
  Button: ({
    children,
    onClick,
    "aria-expanded": ariaExpanded,
  }: {
    children?: React.ReactNode;
    onClick?: () => void;
    "aria-expanded"?: boolean;
  }) => (
    <button type="button" onClick={onClick} aria-expanded={ariaExpanded}>
      {children}
    </button>
  ),
}));

vi.mock("framer-motion", () => {
  const div = (props: any) => {
    const { children, initial, ...rest } = props;
    return (
      <div data-motion-div data-initial={initial === false ? "false" : "animated"} {...rest}>
        {children}
      </div>
    );
  };
  return {
    m: { div },
    AnimatePresence: ({ children }: any) => <>{children}</>,
  };
});

import { DashboardPage } from "./DashboardPage";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function metricCard(id: string) {
  return { id, title: id, value: "1", sub: "", color: "emerald", trend: 0 };
}

describe("DashboardPage metric-card mobile limit", () => {
  let container: HTMLDivElement;
  let root: Root;

  const flushDeferral = () =>
    act(async () => {
      // `DeferredAfterPaint` schedules its stage with setTimeout; advancing the
      // fake clock inside act is what actually commits that stage. Awaiting a real
      // timer here let the deferral fire *before* the first-commit assertion on a
      // loaded CI runner (data-count was 2 instead of 0).
      await vi.advanceTimersByTimeAsync(0);
    });

  // The page defers its heavy body in three nested stages (metric grid → widget
  // tiers → role panel), one task per stage, so a settled tree needs three
  // timer turns after the first commit.
  const settle = async (): Promise<void> => {
    await flushDeferral();
    await flushDeferral();
    await flushDeferral();
  };

  const render = async (): Promise<void> => {
    await act(async () => {
      root.render(<DashboardPage />);
    });
    await settle();
  };

  /** First commit only — what the browser paints before any deferred stage runs. */
  const renderFirstCommit = async (): Promise<void> => {
    await act(async () => {
      root.render(<DashboardPage />);
    });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    state.statItems = [];
    state.showAllMetrics = false;
    state.isDesktop = false;
    state.reducedMotion = false;
    state.widgetTierObserver = null;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  it("caps mobile metric cards at four", async () => {
    state.visibleCards = [1, 2, 3, 4, 5, 6].map((n) => metricCard(`card-${n}`));
    await render();

    const grid = container.querySelector("[data-testid='statistics-grid']") as HTMLElement;
    expect(grid.dataset.count).toBe("4");
    expect(state.statItems).toHaveLength(4);
  });

  it("renders every card on desktop", async () => {
    state.isDesktop = true;
    state.visibleCards = [1, 2, 3, 4, 5, 6].map((n) => metricCard(`card-${n}`));
    await render();

    const grid = container.querySelector("[data-testid='statistics-grid']") as HTMLElement;
    expect(grid.dataset.count).toBe("6");
  });

  it("shows every card on mobile when the show-all disclosure is expanded", async () => {
    state.showAllMetrics = true;
    state.visibleCards = [1, 2, 3, 4, 5, 6].map((n) => metricCard(`card-${n}`));
    await render();

    const grid = container.querySelector("[data-testid='statistics-grid']") as HTMLElement;
    expect(grid.dataset.count).toBe("6");
  });

  it("only offers the show-more toggle on mobile with more than four cards", async () => {
    state.visibleCards = [1, 2, 3, 4, 5].map((n) => metricCard(`card-${n}`));
    await render();
    expect(container.textContent).toContain("dashboard.showAllMetrics");

    state.visibleCards = [1, 2, 3].map((n) => metricCard(`card-${n}`));
    await render();
    expect(container.textContent).not.toContain("dashboard.showAllMetrics");
  });

  it("disables entrance animations under reduced motion", async () => {
    state.reducedMotion = true;
    state.visibleCards = [1, 2].map((n) => metricCard(`card-${n}`));
    await render();

    const motionDivs = container.querySelectorAll("[data-motion-div]");
    expect(motionDivs.length).toBeGreaterThan(0);
    for (const el of motionDivs) {
      expect((el as HTMLElement).dataset.initial).toBe("false");
    }
  });

  it("paints above-the-fold content on the first commit, with no opacity entrance", async () => {
    state.reducedMotion = false;
    state.visibleCards = [1, 2].map((n) => metricCard(`card-${n}`));
    await renderFirstCommit();

    // The greeting and the setup callout carry the dashboard's Largest Contentful
    // Paint candidate. Wrapping either in a motion element that starts at
    // `opacity: 0` hides the content until the animation runs, which pushes LCP out
    // by the animation duration. Lock the first-commit paint so a future entrance
    // animation cannot reintroduce it.
    for (const selector of ["[data-welcome]", "[data-setup]"]) {
      const target = container.querySelector(selector);
      expect(target, `${selector} should render on the first commit`).not.toBeNull();
      for (let node = target as HTMLElement | null; node; node = node.parentElement) {
        expect((node as HTMLElement).dataset.initial).not.toBe("animated");
      }
    }

    // The metric grid must NOT be part of that first commit: a React commit is
    // atomic, so rendering the cards there delays the greeting's paint (measured
    // as ~200 ms of simulated LCP plus TBT on the tenant dashboard).
    const firstCommitGrid = container.querySelector("[data-testid='statistics-grid']");
    expect(firstCommitGrid?.getAttribute("data-count")).toBe("0");
    expect(state.statItems).toHaveLength(0);
  });

  it("mounts the metric grid and widget tiers in follow-up tasks", async () => {
    state.visibleCards = [1, 2].map((n) => metricCard(`card-${n}`));
    await renderFirstCommit();

    expect(container.querySelector("[data-widgets]")).toBeNull();

    await flushDeferral();

    // Stage 1 lands: the real cards replace the skeleton placeholder.
    const grid = container.querySelector("[data-testid='statistics-grid']");
    expect(grid?.getAttribute("data-count")).toBe("2");
    // Stage 2 (widget tiers) is still pending.
    expect(container.querySelector("[data-widgets]")).toBeNull();

    await settle();

    expect(container.querySelector("[data-widgets]")).not.toBeNull();
    expect(container.querySelector("[data-role-panel]")).not.toBeNull();
  });

  it("waits for a real scroll trigger before mounting the report-tier widgets", async () => {
    state.visibleCards = [1, 2].map((n) => metricCard(`card-${n}`));
    await render();

    // Mounting the tier runs `ReportTierGate`, which fetches the analytics report
    // graph. It must not fire while the placeholder only grazes the fold: the
    // observer needs a bottom inset (so a sliver at the fold is not enough) and a
    // threshold low enough that scrolling a little mounts it.
    expect(state.widgetTierObserver).not.toBeNull();
    expect(state.widgetTierObserver?.rootMargin).toContain("-25%");
    expect(state.widgetTierObserver?.threshold).toBeLessThan(0.2);
  });

  it("gates aggregateWidgets on isConfigReady so placeholder widgets do not trigger early fetches", async () => {
    state.customWidgets = [
      {
        id: "seed-1",
        title: "Total Students",
        category: "students",
        collection: "students",
        operation: "count",
        widgetType: "card",
        color: "emerald",
        isPinnedToDashboard: true,
      },
    ];
    state.isConfigReady = false;
    await render();
    expect(state.aggregateWidgets.length).toBe(0);

    state.isConfigReady = true;
    await render();
    expect(state.aggregateWidgets.length).toBe(1);
    state.customWidgets = [];
  });
});
