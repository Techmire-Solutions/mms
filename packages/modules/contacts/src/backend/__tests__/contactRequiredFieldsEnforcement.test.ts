import { describe, expect, it, vi } from "vitest";
import {
  buildContactRequiredFieldsBase,
  setContactFieldRequired,
  type Contact,
  type FieldConfig,
} from "@mms/contracts";

vi.mock("../use-cases/contactLookupsService.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../use-cases/contactLookupsService.js")>()),
  loadContactLookupsMap: vi.fn(async () => null),
}));

import { validateContactDynamic } from "../use-cases/index.js";
import { findContactImportFieldIssues } from "../use-cases/contactImportRequiredFields.js";
import { contactRowToRecord } from "../repository/contactRepositoryMappers.js";
import { mergeContactPatch } from "../use-cases/contactValidationUseCases.js";
import type { ContactWriteContext } from "../use-cases/contactWriteContextTypes.js";

const required = (...ids: string[]): FieldConfig =>
  ids.reduce(
    (config, id) => setContactFieldRequired(config, id, true),
    buildContactRequiredFieldsBase(null),
  );

const contact = (values: Partial<Contact>): Contact =>
  ({ firstName: "Ali", lastName: "Khan", gender: "Male", ...values }) as Contact;

const preview = (
  config: FieldConfig | null,
  rows: Contact[],
  saved: Array<Contact | undefined> = [],
) =>
  findContactImportFieldIssues(
    "demo",
    rows,
    saved,
    { fieldConfig: config } as ContactWriteContext,
    { viewerRole: "admin" },
  );

describe("required contact fields on the server", () => {
  it("refuses a contact without the CNIC the workspace requires, and says which field", async () => {
    await expect(
      validateContactDynamic("demo", contact({}), { fieldConfig: required("basic:cnic") }),
    ).rejects.toMatchObject({
      errors: [{ fieldId: "cnic", tabId: "basic", message: "CNIC is required" }],
    });
  });

  it("words the reason in the language of the person saving", async () => {
    await expect(
      validateContactDynamic("demo", contact({}), {
        fieldConfig: required("basic:cnic"),
        language: "ur",
      }),
    ).rejects.toThrow(/[\u0600-\u06ff]/);
  });

  it("counts a flat phone, email or address value as an entry", async () => {
    const fieldConfig = required("phones", "emails", "addresses");
    await expect(
      validateContactDynamic(
        "demo",
        contact({ phone: "03001234567", email: "ali@example.com", city: "Lahore" }),
        { fieldConfig },
      ),
    ).resolves.toBeUndefined();
    await expect(validateContactDynamic("demo", contact({}), { fieldConfig })).rejects.toThrow(
      "At least one phone number is required.",
    );
  });

  it("lets a system-created contact through with only a name, but still checks formats", async () => {
    const options = { fieldConfig: required("basic:cnic", "phones"), allowMissingRequired: true };
    await expect(
      validateContactDynamic("demo", { firstName: "Guardian" }, options),
    ).resolves.toBeUndefined();
    await expect(
      validateContactDynamic("demo", { firstName: "Guardian", dob: "not-a-date" }, options),
    ).rejects.toThrow();
  });
});

describe("list values a saved contact already holds that Setup does not list", () => {
  const saved = contact({
    addresses: [{ label: "Office", city: "Lahore" }],
    socials: [{ platform: "X", url: "x.com/ali" }],
  } as Partial<Contact>);
  const edit = contact({
    addresses: [{ label: "Office", city: "Multan" }],
  } as Partial<Contact>);

  it("does not stop an edit or an import row over them", async () => {
    const fieldConfig = required();
    await expect(
      validateContactDynamic("demo", mergeContactPatch(saved, edit), {
        fieldConfig,
        savedContacts: [saved],
      }),
    ).resolves.toBeUndefined();
    expect(await preview(fieldConfig, [edit], [saved])).toEqual([null]);
  });

  it("still refuses the same value on a new contact, or another unlisted one on an edit", async () => {
    const fieldConfig = required();
    expect((await preview(fieldConfig, [edit]))[0]).toContain("invalid option");
    const other = contact({ addresses: [{ label: "Nonsense" }] } as Partial<Contact>);
    expect((await preview(fieldConfig, [other], [saved]))[0]).toContain("invalid option");
  });
});

describe("editing a stored contact once a workspace has saved field settings", () => {
  const stored = contactRowToRecord({
    id: "c-1",
    workspaceSubdomain: "demo",
    firstName: "Ali",
    lastName: "Khan",
    fatherName: "Yusuf Khan",
    name: "Ali Khan",
    gender: "Male",
    dob: null,
    cnic: null,
    isSyed: false,
    avatar: null,
    notes: null,
    whatsappStatus: "unknown",
    lastCheckedAt: null,
    aiSummary: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-02T00:00:00Z"),
    createdBy: "u-1",
    updatedBy: "u-1",
    deletedAt: null,
    deletedBy: null,
    deletionReason: null,
    restoredAt: new Date("2026-01-02T00:00:00Z"),
    restoredBy: "u-1",
    deletedWithCascade: false,
  });

  it("accepts the edit although the stored record carries its own delete/restore stamps", async () => {
    const edited = mergeContactPatch(stored, { id: "c-1", lastName: "Raza" } as Contact);
    await expect(
      validateContactDynamic("demo", edited, { fieldConfig: required("basic:fatherName") }),
    ).resolves.toBeUndefined();
  });

  it("still refuses a field nobody defined", async () => {
    await expect(
      validateContactDynamic("demo", { ...stored, bogus: "x" }, { fieldConfig: required() }),
    ).rejects.toThrow("Unknown field(s): bogus");
  });
});

describe("findContactImportFieldIssues", () => {
  it("names the row and the missing field, and passes complete rows", async () => {
    const reasons = await preview(required("basic:cnic"), [
      contact({ name: "Ali Khan" }),
      contact({ name: "Sara Khan", cnic: "35202-1234567-1" }),
    ]);
    expect(reasons[0]).toBe("Ali Khan: CNIC is required");
    expect(reasons[1]).toBeNull();
  });

  it("accepts a matched row when the saved contact already has the value", async () => {
    const config = required("basic:cnic");
    const row = contact({ id: "c-1" });
    expect(await preview(config, [row], [contact({ id: "c-1", cnic: "35202-1234567-1" })])).toEqual(
      [null],
    );
    expect((await preview(config, [row], [contact({ id: "c-1" })]))[0]).toBe(
      "Ali Khan: CNIC is required",
    );
  });

  it("reports nothing while the workspace has no saved field configuration", async () => {
    expect(await preview(null, [contact({})])).toEqual([null]);
  });
});
