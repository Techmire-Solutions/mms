import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AnalyticsHostBridge } from "./AnalyticsHostProvider";
import { AnalyticsHostScope } from "./AnalyticsHostScope";
import { ReportAnalyticsHostScope } from "./ReportAnalyticsHostScope";
import { HasanatHostBridge } from "./HasanatHostProvider";
import { useHasanatDataHost } from "@mms/mod-hasanat/frontend/tenant/host";
import { usePermissions } from "@/tenant/hooks/usePermissions";
import { ensureAnalyticsReportBindings } from "@/providers/analyticsHostBindings";

vi.mock("@mms/fe-core/i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mms/fe-core/i18n")>();
  return { ...actual, ensureDashboardEnglishModulePack: () => Promise.resolve() };
});

/**
 * Reports the hasanat permission host the scope installed.
 *
 * In test mode `useHasanatDataHost()` falls back to a stub instead of throwing, so
 * identity against the app hook — not mere presence — is what proves the real binding
 * is mounted: without it the report tier's hasanat collection hooks resolve a stub
 * that ignores the workspace permission matrix (and throws in production).
 */
function HasanatDataHostProbe(): React.JSX.Element {
  const host = useHasanatDataHost();
  return <span>{host.usePermissions === usePermissions ? "APP_HOST" : "TEST_FALLBACK_HOST"}</span>;
}

describe("analytics host scope mounts the hasanat permission host", () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root!.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  async function render(ui: React.ReactNode): Promise<string> {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(<MemoryRouter>{ui}</MemoryRouter>);
    });
    return container.textContent ?? "";
  }

  it("binds the app hasanat permissions inside the analytics bridge", async () => {
    // Arrange — the analytics bridge is what both scopes render internally.
    const ui = (
      <AnalyticsHostBridge>
        <HasanatDataHostProbe />
      </AnalyticsHostBridge>
    );

    // Act
    const text = await render(ui);

    // Assert
    expect(text).toContain("APP_HOST");
  });

  it("binds the app hasanat permissions on Home, where the widget tier and widget builder read hasanat collections", async () => {
    // Arrange — Home renders the core `AnalyticsHostScope`, not the Reports one.
    const ui = (
      <AnalyticsHostScope>
        <HasanatDataHostProbe />
      </AnalyticsHostScope>
    );

    // Act
    const text = await render(ui);

    // Assert
    expect(text).toContain("APP_HOST");
  });

  it("binds the app hasanat permissions on the Reports tier", async () => {
    // Arrange — the Reports scope waits for the lazy report bindings before rendering,
    // so resolve that shared promise first and assert against a committed tree.
    const ui = (
      <ReportAnalyticsHostScope>
        <HasanatDataHostProbe />
      </ReportAnalyticsHostScope>
    );
    await act(async () => {
      await ensureAnalyticsReportBindings();
    });

    // Act
    const text = await render(ui);

    // Assert
    expect(text).toContain("APP_HOST");
  });

  it("keeps the full hasanat bridge binding the same permissions for the hasanat route", async () => {
    // Arrange — `/hasanat-cards` mounts the full bridge; its own module hooks must
    // resolve the same app permissions, not the analytics data-only binding.
    const ui = (
      <HasanatHostBridge>
        <HasanatDataHostProbe />
      </HasanatHostBridge>
    );

    // Act
    const text = await render(ui);

    // Assert
    expect(text).toContain("APP_HOST");
  });
});
