import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const AUTH_CONTEXT = {
  user: { id: "u1", role: "admin", workspaceSubdomain: "test" },
  isAuthenticated: true,
  authChecked: true,
};

vi.mock("@mms/fe-core/auth/AuthContext", () => ({
  // Both accessors matter: query hooks resolve `useOptionalAuth()` (the provider-tolerant
  // path) while page hooks use `useAuth()`. Returning null from only one silently disables
  // every query and hides the host wiring this test exists to prove.
  useAuth: () => AUTH_CONTEXT,
  useOptionalAuth: () => AUTH_CONTEXT,
}));

vi.mock("@mms/fe-core/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/fe-core/i18n")>();
  return { ...actual, ensureDashboardEnglishModulePack: () => Promise.resolve() };
});

/** Surfaces a missing-host throw instead of letting an error boundary swallow it. */
class ReportBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  override state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override render() {
    if (this.state.error) return <span>THREW: {this.state.error.message}</span>;
    return this.props.children;
  }
}

function WidgetCollectionsProbe({ hook }: { hook: () => unknown }) {
  const collections = hook() as Record<string, unknown>;
  return <span>COLLECTIONS_OK:{Object.keys(collections).length}</span>;
}

describe("report tier hosts in production mode", () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root!.unmount());
    container?.remove();
    root = null;
    container = null;
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("renders the widget collections without a missing-host throw, as it must on every Reports tab", async () => {
    // Production mode removes the host test fallbacks, so an unmounted module host (or an
    // unconfigured analytics host) throws exactly as it does in the deployed app — the
    // class of failure that shipped in #572 and that the test-mode stubs hid.
    vi.resetModules();
    vi.stubEnv("MODE", "production");
    const [{ ReportAnalyticsHostScope }, reportCollections, { ensureAnalyticsReportBindings }] =
      await Promise.all([
        import("@/providers/ReportAnalyticsHostScope"),
        import("@mms/mod-analytics/frontend/tenant/lib/useReportCollections"),
        import("@/providers/analyticsHostBindings"),
      ]);
    await act(async () => {
      await ensureAnalyticsReportBindings();
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } },
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root!.render(
        <QueryClientProvider client={queryClient}>
          <ReportAnalyticsHostScope>
            <ReportBoundary>
              <WidgetCollectionsProbe hook={() => reportCollections.useWidgetCollections()} />
            </ReportBoundary>
          </ReportAnalyticsHostScope>
        </QueryClientProvider>,
      );
    });

    expect(container.textContent).not.toContain("THREW");
    expect(container.textContent).toContain("COLLECTIONS_OK");
    // This is the shard's slowest test by a wide margin: `vi.resetModules()` + a dynamic
    // import of the whole analytics/report host graph in production mode forces a cold
    // transform mid-file, and the graph is re-imported per module registry. It runs in
    // ~0.6s locally but has timed out against the global 15s ceiling on loaded CI runners
    // (Frontend Tests 4/4), where module transform competes with 85 isolation workers.
    // A per-test budget keeps the assertion intact without loosening the global timeout.
  }, 60_000);
});
