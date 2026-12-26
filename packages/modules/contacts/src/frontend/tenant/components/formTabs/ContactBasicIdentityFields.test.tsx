import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ContactBasicIdentityFields } from "./ContactBasicIdentityFields.js";

vi.mock("@mms/fe-core/i18n", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@mms/fe-core/components/FormPrimitives", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  Field: ({
    label,
    required,
    children,
  }: {
    label: string;
    required?: boolean;
    children: React.ReactNode;
  }) => (
    <div data-testid="form-field" data-required={required ? "true" : "false"}>
      <label>
        {label}
        {required ? " *" : ""}
      </label>
      {children}
    </div>
  ),
  EditableSelect: ({
    options,
    value,
    placeholder,
  }: {
    options?: string[];
    value?: string;
    placeholder?: string;
  }) => (
    <div data-testid="editable-select" data-value={value} data-placeholder={placeholder}>
      {(options ?? []).join("|")}
    </div>
  ),
}));

vi.mock("./ContactBasicMetaFields.js", () => ({
  ContactBasicMetaFields: () => <div data-testid="meta-fields">Meta Fields</div>,
}));

describe("ContactBasicIdentityFields Component", () => {
  it("renders firstName, lastName, and gender EditableSelect with default options", () => {
    const html = renderToStaticMarkup(
      <ContactBasicIdentityFields
        contactDraft={{ firstName: "Zayd", lastName: "Harith", gender: "male" }}
        formInstanceId="inst-1"
        isFieldEnabled={() => true}
        isFieldRequired={(_tab, field) => field === "firstName" || field === "gender"}
        getFieldError={() => undefined}
        updateDraft={vi.fn()}
        onUpdateGenders={vi.fn()}
        lockGender={false}
      />,
    );

    expect(html).toContain("contacts.fields.firstName");
    expect(html).toContain("contacts.fields.lastName");
    expect(html).toContain("contacts.fields.gender *");
    expect(html).toContain("male|female");
    expect(html).toContain('data-value="male"');
    expect(html).toContain("Meta Fields");
  });

  it("shows the father's name, marked required when the madrasa requires it", () => {
    const html = renderToStaticMarkup(
      <ContactBasicIdentityFields
        contactDraft={{ firstName: "Zayd", fatherName: "Harith" }}
        formInstanceId="inst-1"
        isFieldEnabled={() => true}
        isFieldRequired={(_tab, field) => field === "fatherName"}
        getFieldError={() => undefined}
        updateDraft={vi.fn()}
        lockGender={false}
      />,
    );

    expect(html).toContain("contacts.fields.fatherName *");
    expect(html).toContain('value="Harith"');
  });

  it("renders custom genders when provided", () => {
    const html = renderToStaticMarkup(
      <ContactBasicIdentityFields
        contactDraft={{ firstName: "Zayd", lastName: "Harith", gender: "other" }}
        formInstanceId="inst-1"
        isFieldEnabled={() => true}
        isFieldRequired={() => false}
        getFieldError={() => undefined}
        updateDraft={vi.fn()}
        genders={["male", "female", "other"]}
        onUpdateGenders={vi.fn()}
        lockGender={false}
      />,
    );

    expect(html).toContain("male|female|other");
    expect(html).toContain('data-value="other"');
  });
});
