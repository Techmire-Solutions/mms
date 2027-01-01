import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ContactForm } from "./ContactForm.js";

const requiredFields = new Set<string>();

vi.mock("@mms/fe-core/i18n", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (params?.name) return `Editing ${params.name}`;
      return key;
    },
    dir: "ltr",
  }),
}));

vi.mock("@mms/fe-core/lib/useGlobalSettings", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  useGlobalSettings: () => ({
    language: "en",
  }),
}));

vi.mock(
  "@mms/mod-contacts/frontend/tenant/components/ContactConfigContext",
  async (importOriginal) => ({
    ...((await importOriginal()) as Record<string, unknown>),
    useContactConfig: () => ({
      enabledTabIds: new Set(["basic", "phones", "emails", "addresses"]),
      requiredTabIds: new Set(["basic"]),
      fields: { basic: [{ key: "firstName" }, { key: "gender" }] },
      isTabFieldEnabled: () => true,
      isTabFieldRequired: (_tab: string, field: string) => requiredFields.has(field),
    }),
  }),
);

vi.mock("../hooks/useContacts.js", () => ({
  useContactById: () => ({ data: undefined, isLoading: false }),
}));

vi.mock("../hooks/useContactFormDraft", () => ({
  useContactFormDraft: () => ({
    contactDraft: { firstName: "Zayd", lastName: "Harith" },
    collectionCounts: { filledPhones: 1 },
    isDirty: false,
    saving: false,
    lookupsError: false,
    validationErrors: [],
    handleSave: vi.fn(),
  }),
}));

vi.mock("@mms/fe-core/components/FormModal", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  FormModal: ({
    title,
    children,
    footerStart,
    formId,
    saveDisabled,
    progress,
    showTabProgress,
  }: {
    title: string;
    children: React.ReactNode;
    footerStart?: React.ReactNode;
    formId?: string;
    saveDisabled?: boolean;
    progress?: number;
    showTabProgress?: boolean;
  }) => (
    <div
      data-testid="form-modal"
      data-form-id={formId}
      data-save-disabled={String(Boolean(saveDisabled))}
      data-progress={progress}
      data-tab-progress={String(showTabProgress ?? true)}
    >
      <h2>{title}</h2>
      <div>{footerStart}</div>
      <div>{children}</div>
    </div>
  ),
}));

vi.mock("./ContactFormTabContent.js", () => ({
  ContactFormTabContent: ({ tab }: { tab: string }) => (
    <div data-testid="tab-content" data-tab={tab}>
      Tab Content
    </div>
  ),
}));

vi.mock("./ContactFormFooterStart.js", () => ({
  ContactFormFooterStart: () => <div data-testid="footer-start">Footer Start</div>,
}));

vi.mock("@mms/fe-core/components/ConfirmAlertDialog", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  ConfirmAlertDialog: () => null,
}));

describe("ContactForm Component", () => {
  it("renders create contact form modal", () => {
    const html = renderToStaticMarkup(
      <ContactForm open={true} onClose={vi.fn()} onSave={vi.fn()} />,
    );

    expect(html).toContain("contacts.form.addTitle");
    expect(html).toContain("Tab Content");
    expect(html).toContain("Footer Start");
  });

  it("opens on the requested tab, or the first visible one when that tab is disabled", () => {
    const render = (initialTab?: string): string =>
      renderToStaticMarkup(
        <ContactForm open initialTab={initialTab} onClose={vi.fn()} onSave={vi.fn()} />,
      );

    expect(render()).toContain('data-tab="basic"');
    expect(render("addresses")).toContain('data-tab="addresses"');
    expect(render("relationship")).toContain('data-tab="basic"');
  });

  it("keeps Save usable with a required field missing, so saving can point to it", () => {
    requiredFields.add("gender");
    const html = renderToStaticMarkup(<ContactForm open onClose={vi.fn()} onSave={vi.fn()} />);
    requiredFields.clear();

    expect(html).toContain('data-save-disabled="false"');
  });

  it("measures progress by filled required fields, not by the open tab", () => {
    const render = (): string =>
      renderToStaticMarkup(<ContactForm open onClose={vi.fn()} onSave={vi.fn()} />);

    requiredFields.clear();
    expect(render()).toContain('data-progress="100"');
    expect(render()).toContain('data-tab-progress="false"');

    requiredFields.add("gender");
    expect(render()).toContain('data-progress="50"');
    requiredFields.clear();
  });

  it("given two open contact forms, should give each its own form id when one is a nested create", () => {
    // Arrange
    const onClose = vi.fn();
    const onSave = vi.fn();

    // Act
    const html = renderToStaticMarkup(
      <>
        <ContactForm open onClose={onClose} onSave={onSave} />
        <ContactForm open onClose={onClose} onSave={onSave} />
      </>,
    );

    // Assert
    const formIds = [...html.matchAll(/data-form-id="([^"]+)"/g)].map((match) => match[1]);
    expect(formIds).toHaveLength(2);
    expect(formIds[0]).not.toBe(formIds[1]);
    expect(html).toContain(`id="${formIds[0]}"`);
    expect(html).toContain(`id="${formIds[1]}"`);
  });
});
