import { describe, expect, it } from "vitest";
import { DEFAULT_COLUMN_REGISTRY } from "./contactColumnRegistry.js";
import { COLUMN_FIELD_MAPPING } from "./contactColumnFieldMapping.js";
import { compileContactColumnExtractor } from "./contactExportExtractors.js";
import { INITIAL_FIELD_SEED } from "./contactFieldSeed.js";
import { mergeContacts } from "./contactMergeUtils.js";
import {
  buildContactRequiredFieldsBase,
  listContactRequirableFields,
  setContactFieldRequired,
} from "./contactRequiredFields.js";
import { CONTACT_SORT_FIELDS } from "./contactSortFields.js";
import { contactsTransferSchema } from "./contactsTransferSchema.js";
import { parseContactsCsv } from "./contactsCsvParser.js";
import type { Contact } from "./contactEntityTypes.js";
import { contactWriteSchema } from "../schemas/contacts.dto.js";

const contact: Contact = { id: "c-1", name: "Bilal Khan", firstName: "Bilal", fatherName: "Yusuf" };

describe("contact father's name", () => {
  it("is an optional built-in field Setup can require", () => {
    const base = buildContactRequiredFieldsBase(null);
    const row = listContactRequirableFields(base).find((item) => item.id === "basic:fatherName");
    expect(row).toMatchObject({ required: false, locked: false, isList: false });
    const next = setContactFieldRequired(base, "basic:fatherName", true);
    expect(next.fields.basic.find((field) => field.key === "fatherName")?.required).toBe(true);
  });

  it("is offered to a workspace whose field settings were saved before it existed", () => {
    const saved = {
      ...buildContactRequiredFieldsBase(null),
      version: 3,
      fields: {
        ...INITIAL_FIELD_SEED,
        basic: INITIAL_FIELD_SEED.basic.filter((field) => field.key !== "fatherName"),
      },
    };
    const rows = listContactRequirableFields(buildContactRequiredFieldsBase(saved));
    expect(rows.filter((row) => row.id === "basic:fatherName")).toHaveLength(1);
  });

  it("is accepted on write, up to the column length", () => {
    expect(contactWriteSchema.safeParse(contact).success).toBe(true);
    expect(contactWriteSchema.safeParse({ ...contact, fatherName: "x".repeat(151) }).success).toBe(
      false,
    );
  });

  it("round-trips through import and export without being taken for the person's name", () => {
    const { rows } = contactsTransferSchema.fromImportCsv(
      "Full Name,Father Name,Gender\nBilal Khan,Yusuf,male\n",
    );
    expect(rows[0]).toMatchObject({ name: "Bilal Khan", fatherName: "Yusuf" });
    const extract = compileContactColumnExtractor("fatherName", { yes: "Yes", no: "No" });
    expect(extract(contact)).toBe("Yusuf");
    const parsed = parseContactsCsv("First Name,Father Name\nBilal,Yusuf\n");
    expect(parsed.contacts[0]?.fatherName).toBe("Yusuf");
  });

  it("can be shown and sorted in the directory, and survives a merge", () => {
    expect(DEFAULT_COLUMN_REGISTRY.find((column) => column.key === "fatherName")).toMatchObject({
      enabled: false,
      sortable: true,
    });
    expect(COLUMN_FIELD_MAPPING.fatherName).toEqual({ tabId: "basic", fieldId: "fatherName" });
    expect(CONTACT_SORT_FIELDS.has("fatherName")).toBe(true);
    expect(mergeContacts({ ...contact, fatherName: "" }, contact).fatherName).toBe("Yusuf");
  });
});
