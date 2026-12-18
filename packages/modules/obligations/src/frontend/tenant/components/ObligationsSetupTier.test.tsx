import React from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Every lazy importer the mocked `React.lazy` starts; `beforeAll` awaits them so no module load
// outlives the test environment (an unawaited import fails as EnvironmentTeardownError).
const pendingLazyImports = vi.hoisted(() => [] as Promise<unknown>[]);

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    lazy: (importer: () => Promise<{ default: React.ComponentType<Record<string, unknown>> }>) => {
      let Component: React.ComponentType<Record<string, unknown>> | null = null;
      pendingLazyImports.push(
        importer().then((m: any) => {
          Component = m.default;
        }),
      );
      return (props: Record<string, unknown>) => {
        if (Component) {
          return React.createElement(Component, props);
        }
        return <div data-testid="lazy-loading" />;
      };
    },
  };
});

import { ObligationsSetupTier } from "./ObligationsSetupTier";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@mms/ui/app/ModuleTierMotion", () => ({
  ModuleTierMotion: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="module-tier-motion">{children}</div>
  ),
}));

vi.mock("@mms/ui/app/SetupReadOnlyMessage", () => ({
  SetupReadOnlyMessage: ({ title }: { title: string }) => (
    <div data-testid="setup-read-only-message">{title}</div>
  ),
}));

vi.mock("@mms/ui/app/SubTabBar", () => ({
  SubTabBar: () => <div data-testid="sub-tab-bar">SubTabBar</div>,
}));

vi.mock("./WakalaTypeManager", () => ({
  default: () => <div data-testid="wakala-type-manager">Wakala Type Manager</div>,
  WakalaTypeManager: () => <div data-testid="wakala-type-manager">Wakala Type Manager</div>,
}));

vi.mock("./invoice/InvoiceTemplateEditor", () => ({
  default: (props: { obligationTypes?: unknown[]; mujtahids?: unknown[]; reps?: unknown[] }) => (
    <div
      data-testid="invoice-template-editor"
      data-types-count={props.obligationTypes?.length ?? 0}
      data-mujtahids-count={props.mujtahids?.length ?? 0}
      data-reps-count={props.reps?.length ?? 0}
    >
      Invoice Template Editor
    </div>
  ),
  InvoiceTemplateEditor: (props: {
    obligationTypes?: unknown[];
    mujtahids?: unknown[];
    reps?: unknown[];
  }) => (
    <div
      data-testid="invoice-template-editor"
      data-types-count={props.obligationTypes?.length ?? 0}
      data-mujtahids-count={props.mujtahids?.length ?? 0}
      data-reps-count={props.reps?.length ?? 0}
    >
      Invoice Template Editor
    </div>
  ),
}));

vi.mock("./ObligationsCatalogueManager", () => ({
  ObligationsCatalogueManager: () => <div data-testid="obligations-catalogue-manager" />,
}));

vi.mock("./commission/ObligationsCommissionManager", () => ({
  ObligationsCommissionManager: () => <div data-testid="obligations-commission-manager" />,
}));

vi.mock("./ObligationsReceiptNumberingSection", () => ({
  default: () => (
    <div data-testid="obligations-receipt-numbering-section">Receipt Numbering Section</div>
  ),
  ObligationsReceiptNumberingSection: () => (
    <div data-testid="obligations-receipt-numbering-section">Receipt Numbering Section</div>
  ),
}));

describe("ObligationsSetupTier Component", () => {
  beforeAll(async () => {
    await Promise.all(pendingLazyImports);
  });

  const defaultProps = {
    tabs: [
      { id: "wakala", label: "Wakala" },
      { id: "numbering", label: "Receipt Numbering" },
      { id: "invoice_template", label: "Invoice Template" },
    ],
    activeTab: "wakala",
    canEditSetup: true,
    obligationTypes: [{ id: "type-1", name: "Khums" } as unknown as never],
    mujtahids: [{ id: "muj-1", name: "Sistani" } as unknown as never],
    reps: [{ id: "rep-1", name: "Representative" } as unknown as never],
    wakalaTypes: [],
    distributions: [],
    onTabChange: vi.fn(),
    onChangeTypes: vi.fn(),
    onChangeMujtahids: vi.fn(),
    onChangeReps: vi.fn(),
    onChangeWakala: vi.fn(),
    onChangeDistributions: vi.fn(),
  };

  it("renders subtab bar and tier motion in editable mode", () => {
    const html = renderToStaticMarkup(<ObligationsSetupTier {...defaultProps} />);
    expect(html).toContain("module-tier-motion");
    expect(html).toContain("SubTabBar");
    expect(html).toContain("wakala-type-manager");
  });

  it("renders invoice template editor with lookups when activeTab is invoice_template", () => {
    const html = renderToStaticMarkup(
      <ObligationsSetupTier {...defaultProps} activeTab="invoice_template" />,
    );
    expect(html).toContain("invoice-template-editor");
    expect(html).toContain('data-types-count="1"');
    expect(html).toContain('data-mujtahids-count="1"');
    expect(html).toContain('data-reps-count="1"');
  });

  it("renders receipt numbering section when activeTab is numbering", () => {
    const html = renderToStaticMarkup(
      <ObligationsSetupTier
        {...defaultProps}
        tabs={[...defaultProps.tabs, { id: "numbering", label: "Receipt Numbering" }]}
        activeTab="numbering"
      />,
    );
    expect(html).toContain("obligations-receipt-numbering-section");
  });

  it("renders the commission manager when activeTab is commission", () => {
    const html = renderToStaticMarkup(
      <ObligationsSetupTier
        {...defaultProps}
        tabs={[...defaultProps.tabs, { id: "commission", label: "Commission" }]}
        activeTab="commission"
      />,
    );
    expect(html).toContain("obligations-commission-manager");
  });

  it("renders read-only message when canEditSetup is false", () => {
    const html = renderToStaticMarkup(
      <ObligationsSetupTier {...defaultProps} canEditSetup={false} />,
    );
    expect(html).toContain("setup-read-only-message");
    expect(html).toContain("obligations.setup.readOnly");
  });
});
