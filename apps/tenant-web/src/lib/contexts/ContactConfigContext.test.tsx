import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { buildContactRequiredFieldsBase, setContactFieldRequired } from "@mms/contracts";
import {
  ContactConfigProvider,
  useContactConfig,
} from "@mms/mod-contacts/frontend/tenant/components/ContactConfigContext";
import { ContactsHostProvider, useContactsHost } from "@mms/mod-contacts/frontend/tenant/host";

vi.mock("@mms/fe-core/auth/AuthContext", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));

vi.mock("@mms/mod-contacts/frontend/tenant/hooks/useContactSetupConfig", () => ({
  useContactPreferencesQuery: () => ({ data: undefined }),
  useContactPreferencesMutation: () => ({ mutateAsync: vi.fn() }),
}));

const mockCountryCodes = [{ country: "PK", code: "+92" }];
const mockLookups = {
  genders: ["Male", "Female"],
  socialPlatforms: ["Twitter", "LinkedIn"],
  relationships: ["Parent", "Child"],
  phoneLabels: ["Mobile", "Work"],
  emailLabels: ["Personal", "Work"],
  addressLabels: ["Home", "Office"],
  countryCodes: mockCountryCodes,
  educationDegrees: ["BSc"],
  employmentTypes: ["Full-time"],
  skillCategories: ["IT"],
  skillProficiencies: ["Expert"],
  bankNames: ["Meezan"],
  tags: ["VIP"],
};

vi.mock("@mms/mod-contacts/frontend/tenant/hooks/useContactLookups", () => ({
  useContactLookupsQuery: () => ({
    data: mockLookups,
    isLoading: false,
    error: null,
  }),
  useContactLookupMutation: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock("@mms/mod-contacts/frontend/tenant/hooks/useContactsQueries", () => ({
  useContactsContractFieldConfig: () => ({ data: { status: 200, body: { config: null } } }),
  useContactsContractUpdateFieldConfig: () => ({ mutateAsync: vi.fn() }),
}));

describe("ContactConfigContext", () => {
  it("applies the workspace's saved required fields, tabs and version to the form", () => {
    const base = buildContactRequiredFieldsBase(null);
    const saved = setContactFieldRequired(
      setContactFieldRequired(base, "basic:cnic", true),
      "phones",
      true,
    );
    let config: ReturnType<typeof useContactConfig> | undefined;
    let host: ReturnType<typeof useContactsHost> | undefined;
    function CaptureHost() {
      host = useContactsHost();
      return null;
    }
    function Consumer() {
      config = useContactConfig();
      return null;
    }
    const root = createRoot(document.createElement("div"));
    act(() => root.render(<CaptureHost />));
    if (!host) throw new Error("test host unavailable");
    const value = {
      ...host,
      useContactsContractFieldConfig: () => ({
        data: { status: 200, body: { config: { ...saved, version: 5 } } },
      }),
    };
    act(() => {
      root.render(
        <ContactsHostProvider value={value}>
          <ContactConfigProvider>
            <Consumer />
          </ContactConfigProvider>
        </ContactsHostProvider>,
      );
    });
    expect(config?.isTabFieldRequired("basic", "cnic")).toBe(true);
    expect(config?.isTabFieldRequired("basic", "dob")).toBe(false);
    expect(config?.requiredTabIds.has("phones")).toBe(true);
    // The server refuses a form saved against another version.
    expect(config?.fieldConfigVersion).toBe(5);
    act(() => root.unmount());
  });

  it("provides stable context value across re-renders when data has not changed", () => {
    const observedValues: ReturnType<typeof useContactConfig>[] = [];

    function Consumer() {
      const config = useContactConfig();
      observedValues.push(config);
      return <div>{config.defaultPhoneCountryCode}</div>;
    }

    const container = document.createElement("div");
    const root = createRoot(container);

    act(() => {
      root.render(
        <ContactConfigProvider>
          <Consumer />
        </ContactConfigProvider>,
      );
    });

    for (let i = 0; i < 5; i++) {
      act(() => {
        root.render(
          <ContactConfigProvider>
            <Consumer />
          </ContactConfigProvider>,
        );
      });
    }

    expect(observedValues.length).toBeGreaterThan(1);
    const firstVal = observedValues[0];
    for (const val of observedValues) {
      expect(val).toBe(firstVal);
    }

    act(() => {
      root.unmount();
    });
  });
});
