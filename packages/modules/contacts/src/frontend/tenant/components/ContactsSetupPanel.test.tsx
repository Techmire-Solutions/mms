import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DEFAULT_CONTACT_PREFERENCES } from "@mms/contracts";
import { ContactsSetupPanel } from "./ContactsSetupPanel.js";

vi.mock("../hooks/useContactsSetupPanelState", () => ({
  useContactsSetupPanelState: () => ({
    saved: false,
    prefs: DEFAULT_CONTACT_PREFERENCES,
    isSaving: false,
    isPrefsDirty: false,
    updatePreference: vi.fn(),
    handleSave: vi.fn(),
  }),
}));

vi.mock("../hooks/useContactsRequiredFieldsSetup", () => ({
  useContactsRequiredFieldsSetup: () => ({
    rows: [
      { id: "basic:firstName", label: "First Name", required: true, locked: true, isList: false },
      { id: "basic:cnic", label: "CNIC", required: false, locked: false, isList: false },
      { id: "phones", label: "Phones", required: true, locked: false, isList: true },
    ],
    ready: true,
    loadFailed: false,
    isDirty: true,
    saving: false,
    setRequired: vi.fn(),
    save: vi.fn(),
  }),
}));

vi.mock("@mms/fe-core/i18n", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("./ContactsPreferencesSection.js", () => ({
  ContactsPreferencesSection: () => <div data-testid="prefs-section">Preferences Section</div>,
}));

describe("ContactsSetupPanel Component", () => {
  it("renders preferences section and save footer", () => {
    const html = renderToStaticMarkup(<ContactsSetupPanel />);

    expect(html).toContain("Preferences Section");
    expect(html).toContain("contacts.setup.saveAndApply");
  });

  it("lists the required-field switches and warns about unsaved changes to them", () => {
    const html = renderToStaticMarkup(<ContactsSetupPanel />);

    expect(html).toContain("contacts.setup.requiredFields");
    expect(html).toContain("CNIC");
    expect(html).toContain("contacts.setup.requiredFieldsAlways");
    expect(html).toContain("contacts.setup.requiredFieldsAtLeastOne");
    expect(html).toContain("contacts.setup.unsavedWarning");
  });
});
