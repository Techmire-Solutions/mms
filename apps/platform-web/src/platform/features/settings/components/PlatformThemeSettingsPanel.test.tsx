import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatPlatformFooterDefault } from "@mms/contracts";
import PlatformThemeSettingsPanel from "./PlatformThemeSettingsPanel";

const mocks = vi.hoisted(() => {
  const branding = {
    productName: "Institute Management System",
    consoleTitle: "Platform Console",
    tagline: "",
    primaryColor: "#0f766e",
    secondaryColor: "#f59e0b",
    cornerStyle: "soft",
    logoUrl: "",
    faviconUrl: "",
    footerText: "Old footer",
    email: "",
    phone: "",
    website: "",
    legalName: "",
    registrationNumber: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    region: "",
    postalCode: "",
    country: "",
    socialLinks: [],
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
  return {
    branding,
    query: {
      data: branding as typeof branding | undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    },
    settings: { data: { themeMode: "light" } },
    update: { mutateAsync: vi.fn(), isPending: false },
    saved: { saved: false, flashSaved: vi.fn() },
    setSearchParams: vi.fn(),
    preview: vi.fn(),
    clearPreview: vi.fn(),
    applyApexTheme: vi.fn(),
    applyLogoColors: vi.fn(),
    applyBestPair: vi.fn(),
    setSampleLogo: vi.fn(),
    clearSampleLogo: vi.fn(),
  };
});

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("react-router-dom", () => ({
  useSearchParams: () => [new URLSearchParams(), mocks.setSearchParams],
}));

vi.mock("@mms/fe-core/hooks/useSystemThemeListener", () => ({
  useSystemThemeListener: () => false,
}));

vi.mock("@mms/fe-core/hooks/useSavedFlash", () => ({
  useSavedFlash: () => ({ saved: mocks.saved.saved, flashSaved: mocks.saved.flashSaved }),
}));

vi.mock("@mms/fe-core/components/branding/BrandingShared", () => ({
  FieldHint: () => null,
}));

vi.mock("@mms/fe-core/components/branding/ThemeModeSelector", () => ({
  default: ({ value, onChange }: { value: string; onChange: (mode: string) => void }) => (
    <div data-testid="theme-mode" data-value={value}>
      <button type="button" onClick={() => onChange("dark")}>
        mode-dark
      </button>
    </div>
  ),
}));

vi.mock("@mms/fe-core/components/branding/CornerStyleSelector", () => ({
  default: ({ value, onChange }: { value: string; onChange: (style: string) => void }) => (
    <div data-testid="corner-style" data-value={value}>
      <button type="button" onClick={() => onChange("sharp")}>
        corner-sharp
      </button>
    </div>
  ),
}));

vi.mock("@mms/fe-core/components/branding/ThemeSettingsColoursSection", () => ({
  ThemeSettingsColoursSection: (props: {
    onPrimaryChange: (hex: string) => void;
    onSecondaryChange: (hex: string) => void;
    onApplyBestPair: () => void;
    onApplyPreset: (primary: string, secondary: string) => void;
    onApplyLogoColors: () => void;
    onGoToInstitution: () => void;
    onSetSampleLogo: () => void;
    onClearSampleLogo: () => void;
  }) => (
    <div data-testid="colours">
      <button type="button" onClick={() => props.onPrimaryChange("#111111")}>
        colour-primary
      </button>
      <button type="button" onClick={() => props.onSecondaryChange("#222222")}>
        colour-secondary
      </button>
      <button type="button" onClick={props.onApplyBestPair}>
        colour-best-pair
      </button>
      <button type="button" onClick={() => props.onApplyPreset("#333333", "#444444")}>
        colour-preset
      </button>
      <button type="button" onClick={props.onApplyLogoColors}>
        colour-apply-logo
      </button>
      <button type="button" onClick={props.onGoToInstitution}>
        colour-goto-branding
      </button>
      <button type="button" onClick={props.onSetSampleLogo}>
        colour-sample
      </button>
      <button type="button" onClick={props.onClearSampleLogo}>
        colour-clear-sample
      </button>
    </div>
  ),
}));

vi.mock("@mms/fe-core/components/branding/ThemeSettingsFooterSection", () => ({
  ThemeSettingsFooterSection: (props: {
    footerText: string;
    onFooterChange: (value: string) => void;
    onGenerateFooter: () => void;
  }) => (
    <div data-testid="footer-section">
      <input
        aria-label="footer-input"
        value={props.footerText}
        onChange={(event) => props.onFooterChange(event.target.value)}
      />
      <button type="button" onClick={props.onGenerateFooter}>
        footer-generate
      </button>
    </div>
  ),
}));

vi.mock("@mms/fe-core/components/SettingsShell", () => ({
  SettingsColoursBadge: () => <span data-testid="colours-badge" />,
  SettingsPanel: ({
    footer,
    children,
  }: {
    footer?: React.ReactNode;
    children?: React.ReactNode;
  }) => (
    <div data-testid="settings-panel">
      {children}
      {footer}
    </div>
  ),
}));

vi.mock("@mms/fe-core/components/SettingsFormActions", () => ({
  SettingsFormActions: ({
    onSave,
    onDiscard,
    children,
  }: {
    onSave: () => void;
    onDiscard: () => void;
    children?: React.ReactNode;
  }) => (
    <div data-testid="form-actions">
      <button type="button" onClick={onSave}>
        action-save
      </button>
      <button type="button" onClick={onDiscard}>
        action-discard
      </button>
      {children}
    </div>
  ),
}));

vi.mock("@/components/app/SectionCard", () => ({
  SectionCard: ({ title, children }: { title?: string; children?: React.ReactNode }) => (
    <section data-title={title}>{children}</section>
  ),
}));

vi.mock("@/components/app/Alert", () => ({
  Alert: ({ description, action }: { description?: React.ReactNode; action?: React.ReactNode }) => (
    <div data-testid="alert">
      {description}
      {action}
    </div>
  ),
}));

vi.mock("@/lib/branding/apexPlatformTheme", () => ({
  applyApexPlatformTheme: mocks.applyApexTheme,
}));

vi.mock("@/lib/branding/platformBrandingStore", () => ({
  previewPlatformBranding: mocks.preview,
  clearPlatformBrandingPreview: mocks.clearPreview,
}));

vi.mock("@/hooks/useApplyLogoColors", () => ({
  useApplyLogoColors: () => ({
    applying: false,
    effectiveLogoUrl: "",
    isSample: false,
    extractedPalette: null,
    proportions: null,
    bestPair: null,
    apply: mocks.applyLogoColors,
    applyBestPair: mocks.applyBestPair,
    setSampleLogo: mocks.setSampleLogo,
    clearSampleLogo: mocks.clearSampleLogo,
  }),
}));

vi.mock("@/platform/features/settings/hooks/usePlatformBrandingData", () => ({
  usePlatformBrandingQuery: () => mocks.query,
  useUpdatePlatformBranding: () => mocks.update,
}));

vi.mock("@/platform/features/settings/hooks/usePlatformSettings", () => ({
  usePlatformSettingsQuery: () => mocks.settings,
}));

vi.mock("@/platform/features/auth/lib/platformAuthErrors", () => ({
  getPlatformErrorMessage: () => "platform.loadFailed",
}));

describe("PlatformThemeSettingsPanel", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    mocks.query.data = mocks.branding;
    mocks.query.isLoading = false;
    mocks.query.isError = false;
    mocks.settings.data = { themeMode: "light" };
    mocks.update.isPending = false;
    mocks.saved.saved = false;
    mocks.update.mutateAsync.mockReset();
    mocks.query.refetch.mockReset();
    mocks.saved.flashSaved.mockReset();
    mocks.setSearchParams.mockReset();
    mocks.preview.mockReset();
    mocks.clearPreview.mockReset();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  // The panel seeds its draft from the first *resolved* branding value (the real
  // mount goes through the query's loading state), so render once while the
  // query is unresolved, then again with data to exercise the same transition.
  async function render(): Promise<void> {
    mocks.query.data = undefined;
    await act(async () => {
      root.render(<PlatformThemeSettingsPanel />);
    });
    mocks.query.data = mocks.branding;
    await act(async () => {
      root.render(<PlatformThemeSettingsPanel />);
    });
  }

  function button(label: string): HTMLButtonElement {
    const found = [...container.querySelectorAll("button")].find(
      (element) => element.textContent === label,
    );
    if (!found) throw new Error(`Missing button: ${label}`);
    return found as HTMLButtonElement;
  }

  async function click(element: HTMLElement): Promise<void> {
    await act(async () => {
      element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
  }

  it("renders the saved theme and previews unsaved edits", async () => {
    await render();

    expect(container.querySelector('[data-testid="theme-mode"]')?.getAttribute("data-value")).toBe(
      "light",
    );
    expect(
      container.querySelector('[data-testid="corner-style"]')?.getAttribute("data-value"),
    ).toBe("soft");
    expect(mocks.preview).toHaveBeenCalled();

    await click(button("mode-dark"));
    expect(mocks.preview).toHaveBeenLastCalledWith(expect.any(Object), "dark");
    expect(mocks.applyApexTheme).toHaveBeenCalled();
    // Editing re-runs the preview effect: the previous preview is cleared first.
    expect(mocks.clearPreview).toHaveBeenCalled();
  });

  it("saves the draft with the server version as the optimistic-concurrency baseline", async () => {
    mocks.update.mutateAsync.mockResolvedValue(undefined);
    await render();

    await click(button("colour-primary"));
    await click(button("footer-generate"));
    await click(button("action-save"));

    expect(mocks.update.mutateAsync).toHaveBeenCalledWith({
      branding: {
        primaryColor: "#111111",
        secondaryColor: "#f59e0b",
        cornerStyle: "soft",
        footerText: formatPlatformFooterDefault("Institute Management System", "en"),
      },
      themeMode: "light",
      expectedUpdatedAt: "2026-12-01T00:00:00.000Z",
    });
    expect(mocks.saved.flashSaved).toHaveBeenCalled();
  });

  it("resets to the platform defaults and discards back to the server draft", async () => {
    await render();

    await click(button("corner-sharp"));
    expect(
      container.querySelector('[data-testid="corner-style"]')?.getAttribute("data-value"),
    ).toBe("sharp");

    await click(button("action-discard"));
    expect(
      container.querySelector('[data-testid="corner-style"]')?.getAttribute("data-value"),
    ).toBe("soft");

    await click(button("mode-dark"));
    await click(button("theme.resetDefaults"));
    expect(container.querySelector('[data-testid="theme-mode"]')?.getAttribute("data-value")).toBe(
      "system",
    );
  });

  it("applies the logo-derived and preset colour callbacks", async () => {
    await render();

    await click(button("colour-best-pair"));
    expect(mocks.applyBestPair).toHaveBeenCalled();
    await click(button("colour-apply-logo"));
    expect(mocks.applyLogoColors).toHaveBeenCalled();
    await click(button("colour-sample"));
    expect(mocks.setSampleLogo).toHaveBeenCalled();
    await click(button("colour-clear-sample"));
    expect(mocks.clearSampleLogo).toHaveBeenCalled();
    await click(button("colour-secondary"));
    await click(button("colour-preset"));
    const previewed = mocks.preview.mock.calls.at(-1)?.[0] as { primaryColor: string };
    expect(previewed.primaryColor).toBe("#333333");
  });

  it("routes the Institution shortcut through the section search param", async () => {
    await render();

    await click(button("colour-goto-branding"));

    expect(mocks.setSearchParams).toHaveBeenCalledTimes(1);
    const updater = mocks.setSearchParams.mock.calls[0]![0] as (
      prev: URLSearchParams,
    ) => URLSearchParams;
    expect(updater(new URLSearchParams()).get("section")).toBe("branding");
  });

  it("shows an error alert with a working retry", async () => {
    mocks.query.isError = true;
    await render();

    expect(container.textContent).toContain("platform.loadFailedHint");
    await click(button("common.retry"));
    expect(mocks.query.refetch).toHaveBeenCalled();
  });

  it("shows the skeleton while branding loads", async () => {
    mocks.query.isLoading = true;
    await render();

    expect(container.querySelector('[data-testid="card-skeleton"]')).not.toBeNull();
  });

  it("surfaces a save failure inline without flashing the saved badge", async () => {
    mocks.update.mutateAsync.mockRejectedValue(new Error("nope"));
    await render();

    await click(button("action-save"));
    expect(mocks.saved.flashSaved).not.toHaveBeenCalled();
    expect(container.textContent).toContain("platform.loadFailed");
  });
});
