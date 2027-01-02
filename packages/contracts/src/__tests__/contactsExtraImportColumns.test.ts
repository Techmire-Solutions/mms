import { describe, expect, it } from "vitest";
import { ALL_CONTACT_FORM_EXPORT_COLUMNS } from "../contacts/contactExportColumns.js";
import { contactsTransferSchema } from "../contacts/contactsTransferSchema.js";
import { takeContactsExtraImportColumns } from "../contacts/contactsTransferExtraColumns.js";
import { normalizeWhatsAppStatus } from "../contacts/contactWhatsAppStatus.js";
import { partitionContactsImportRecords } from "../schemas/contactsImport.dto.js";
import { parseContactsCsv } from "../contacts/contactsCsvParser.js";

const EXPORT_HEADERS = ALL_CONTACT_FORM_EXPORT_COLUMNS.map((column) => column.label);

function exportRow(values: Record<string, string>): string[] {
  return ALL_CONTACT_FORM_EXPORT_COLUMNS.map((column) => values[column.id] ?? "");
}

describe("Contacts CSV import reads the full Contacts export", () => {
  it("knows every column the Contacts export writes", () => {
    const result = contactsTransferSchema.mapGrid([
      EXPORT_HEADERS,
      exportRow({ name: "Ali Raza" }),
    ]);
    expect(result.unexpectedHeaders).toEqual([]);
    expect(result.rows).toHaveLength(1);
  });

  it("given job dates a spreadsheet re-saved day-first, should store them as YYYY-MM-DD", () => {
    // Arrange
    const { rows } = contactsTransferSchema.mapGrid([
      EXPORT_HEADERS,
      exportRow({
        name: "Ali Raza",
        experience_title: "Teacher; Clerk",
        experience_organization: "City School; Board Office",
        experience_startDate: "01/09/2025; 2023-01-01",
        experience_endDate: "31/01/2026; ",
      }),
    ]);

    // Act
    const { fields } = takeContactsExtraImportColumns(rows[0] as Record<string, unknown>);

    // Assert
    expect(fields.experience?.map((job) => [job.startDate, job.endDate])).toEqual([
      ["2025-09-01", "2026-01-31"],
      ["2023-01-01", undefined],
    ]);
  });

  it("still reports columns that are not part of the export", () => {
    const result = contactsTransferSchema.mapGrid([
      ["Full Name", "Favourite Colour"],
      ["Ali Raza", "Blue"],
    ]);
    expect(result.unexpectedHeaders).toEqual(["Favourite Colour"]);
  });

  it("rebuilds education, jobs, skills, relationships and bank accounts", () => {
    const { rows } = contactsTransferSchema.mapGrid([
      EXPORT_HEADERS,
      exportRow({
        id: "c_123",
        name: "Ali Raza",
        whatsappStatus: "Registered",
        education_degree: "BA; MA",
        education_institution: "Jamia; University",
        experience_title: "Teacher",
        experience_organization: "Madrasa",
        skills_name: "Tajweed",
        relationship_contact: "Raza Khan",
        relationship_type: "Father",
        relationship_contactId: "c_999",
        bank_name: "HBL",
        bank_accountNumber: "0123",
        createdBy: "someone",
      }),
    ]);
    const row = rows[0] as Record<string, unknown>;
    expect(row.id).toBeUndefined();
    expect(row.createdBy).toBeUndefined();
    const { fields, extraKeys } = takeContactsExtraImportColumns(row);
    expect(extraKeys).toContain("education_degree");
    expect(fields.whatsappStatus).toBe("REGISTERED");
    expect(fields.education).toEqual([
      expect.objectContaining({ degree: "BA", institution: "Jamia" }),
      expect.objectContaining({ degree: "MA", institution: "University" }),
    ]);
    expect(fields.experience).toEqual([
      expect.objectContaining({ title: "Teacher", organization: "Madrasa" }),
    ]);
    expect(fields.skills).toEqual([expect.objectContaining({ name: "Tajweed" })]);
    expect(fields.relationshipContacts).toEqual([
      expect.objectContaining({ name: "Raza Khan", relationship: "Father" }),
    ]);
    expect(fields.relationshipContacts?.[0]).not.toHaveProperty("contactId");
    expect(fields.bankDetails).toEqual([
      expect.objectContaining({ bankName: "HBL", accountNumber: "0123" }),
    ]);
  });

  it("given relationships the server inferred, should import only the typed ones", () => {
    // Arrange: the export writes a nameless link by its id and flags derived links "Yes".
    const { rows } = contactsTransferSchema.mapGrid([
      EXPORT_HEADERS,
      exportRow({
        name: "Abas Raza",
        relationship_contact: "01a240b6-7b3e; Raza Khan; 01a25427-8d97",
        relationship_type: "Child; Father; Dependent",
        relationship_contactId: "01a240b6-7b3e; ; 01a25427-8d97",
        relationship_inferred: "Yes; No; Yes",
      }),
    ]);

    // Act
    const { fields } = takeContactsExtraImportColumns(rows[0] as Record<string, unknown>);

    // Assert
    expect(fields.relationshipContacts).toEqual([
      expect.objectContaining({ name: "Raza Khan", relationship: "Father" }),
    ]);
  });

  it("leaves out lists whose columns are empty", () => {
    const { fields } = takeContactsExtraImportColumns({ name: "Ali" });
    expect(fields).toEqual({});
  });
});

describe("WhatsApp status on import", () => {
  it("normalises case, spaces and older labels", () => {
    expect(normalizeWhatsAppStatus("Registered")).toBe("REGISTERED");
    expect(normalizeWhatsAppStatus("not registered")).toBe("NOT_REGISTERED");
    expect(normalizeWhatsAppStatus("UNCHECKED")).toBe("PENDING");
    expect(normalizeWhatsAppStatus("unknown")).toBeUndefined();
    expect(normalizeWhatsAppStatus("")).toBeUndefined();
    expect(normalizeWhatsAppStatus(undefined)).toBeUndefined();
  });

  it("never rejects a contact over its WhatsApp status", () => {
    const partition = partitionContactsImportRecords([
      { firstName: "Muhammad", whatsappStatus: "Registered" },
      { firstName: "Hassan", whatsappStatus: "something else" },
      {
        firstName: "Bilal",
        phones: [{ number: "03001234567", whatsappStatus: "unchecked" }],
      },
    ]);
    expect(partition.errors).toEqual([]);
    expect(partition.valid[0]?.whatsappStatus).toBe("REGISTERED");
    expect(partition.valid[1]).not.toHaveProperty("whatsappStatus");
    expect(partition.valid[2]?.phones?.[0]?.whatsappStatus).toBe("PENDING");
  });

  it("normalises the status in the full contacts CSV parser", () => {
    const { contacts } = parseContactsCsv(
      "Full Name,WhatsApp Status,Phone Number,Phone WhatsApp Status\nAli,Not Registered,03001234567,bogus\n",
    );
    expect(contacts[0]?.whatsappStatus).toBe("NOT_REGISTERED");
    expect(contacts[0]?.phones?.[0]).not.toHaveProperty("whatsappStatus");
  });
});
