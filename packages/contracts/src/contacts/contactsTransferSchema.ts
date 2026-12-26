/**
 * @file contactsTransferSchema.ts
 * @description Standardized, DRY and symmetric SSOT data transfer schema for Contacts.
 *
 * Enforces:
 * 1. Field Whitelist: Only human-readable form fields are exported/imported.
 *    Internal metadata (id, createdAt, updatedAt, createdBy, tenantId) is excluded.
 * 2. Bidirectional Sync: Exported headers match import headers exactly.
 * 3. SSOT: Consolidates columns, labels, samples, extractors, and parsers in one place.
 */

import type { Contact } from "./contactEntityTypes.js";
import { resolveContactsExtraImportHeader } from "./contactsTransferExtraColumns.js";
import {
  IMPORT_DATE_FORMAT_HINT,
  parseImportChoice,
  parseImportDate,
} from "../dataTransfer/core/importValueParsers.js";
import { GENDERS } from "./contactPreferenceConstants.js";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../dataTransfer/index.js";

export const contactsTransferSchema: ModuleTransferSchema<Contact> =
  createModuleTransferSchema<Contact>({
    moduleId: "contacts",
    entityNounPlural: "contacts",
    defaultFilename: "contacts.csv",
    // Every column of the full Contacts export (education, jobs, skills, relationships, bank,
    // per-item flags) is read back; the client import rebuilds the nested lists from them.
    resolveExtraImportHeader: resolveContactsExtraImportHeader,
    fields: [
      {
        key: "name",
        label: "Full Name",
        aliases: [
          "Name",
          "full_name",
          "Contact Name",
          "contactname",
          "Display Name",
          "File As",
          "Student Name",
          "Guardian Name",
          "Parent Name",
          "Person Name",
          "Contact",
        ],
        fallbackKeys: ["firstName", "lastName"],
        required: true,
        sample: "Zayd ibn Ali",
        format: "Full name, or fill First Name and Last Name instead",
        extract: (c) => c.name || [c.firstName, c.lastName].filter(Boolean).join(" ") || "",
      },
      {
        key: "firstName",
        label: "First Name",
        aliases: ["first_name", "First", "given_name"],
        sample: "Zayd",
        extract: (c) => c.firstName || "",
      },
      {
        key: "lastName",
        label: "Last Name",
        aliases: ["last_name", "Last", "surname"],
        sample: "ibn Ali",
        extract: (c) => c.lastName || "",
      },
      {
        key: "fatherName",
        label: "Father Name",
        aliases: ["father_name", "Father", "Father's Name", "Fathers Name"],
        sample: "Ali ibn Husayn",
        extract: (c) => c.fatherName || "",
      },
      {
        key: "gender",
        label: "Gender",
        aliases: ["Sex"],
        sample: "male",
        format: GENDERS.join(" or "),
        extract: (c) => c.gender || "",
        parse: parseImportChoice,
      },
      {
        key: "dob",
        label: "Date of Birth",
        aliases: ["dob", "date_of_birth", "Birth Date", "birthday"],
        sample: "1990-05-15",
        format: IMPORT_DATE_FORMAT_HINT,
        extract: (c) => c.dob || "",
        parse: parseImportDate,
      },
      {
        key: "cnic",
        label: "National ID",
        aliases: ["CNIC", "cnic", "CNIC / National ID", "id_number", "national_id"],
        sample: "42101-1234567-1",
        format: "13 digits, dashes optional (42101-1234567-1)",
        extract: (c) => c.cnic || "",
      },
      {
        key: "isSyed",
        label: "Is Syed",
        aliases: ["syed", "is_syed"],
        sample: "No",
        format: "Yes or No",
        extract: (c) => (c.isSyed ? "Yes" : "No"),
        parse: (raw) => {
          const v = raw.trim().toLowerCase();
          return v === "yes" || v === "true" || v === "1";
        },
      },
      {
        key: "phone",
        label: "Phone Number",
        aliases: [
          "phone_number",
          "Mobile",
          "cell",
          "Phone",
          "Primary Phone",
          "Mobile Phone",
          "Phone 1 - Value",
          "Contact Number",
        ],
        sample: "+923001234567",
        format: "International format with country code (+923001234567)",
        extract: (c) => c.phones?.[0]?.number ?? "",
        parse: (raw) => raw.trim().replace(/^'+/, ""),
      },
      {
        key: "email",
        label: "Email Address",
        aliases: ["email_address", "Email", "Mail", "Primary Email", "E-mail 1 - Value", "E-mail"],
        sample: "zayd@example.com",
        format: "name@example.com",
        extract: (c) => c.emails?.[0]?.address ?? "",
        parse: (raw) => raw.trim().toLowerCase(),
      },
      {
        key: "line1",
        label: "Street Address",
        aliases: ["address", "address_line1", "Street"],
        sample: "House 14, Street 5, Block B",
        extract: (c) => c.addresses?.[0]?.line1 ?? "",
      },
      {
        key: "city",
        label: "City",
        aliases: ["Town"],
        sample: "Karachi",
        extract: (c) => c.addresses?.[0]?.city ?? "",
      },
      {
        key: "state",
        label: "State / Province",
        aliases: ["Province", "Region"],
        sample: "Sindh",
        extract: (c) => c.addresses?.[0]?.state ?? "",
      },
      {
        key: "country",
        label: "Country",
        aliases: ["Nation"],
        sample: "Pakistan",
        extract: (c) => c.addresses?.[0]?.country ?? "",
      },
      // Per-item detail columns written by the Contacts export ("; "-joined, one slot per
      // item). Import-only here: the client import folds them into the phone/email/address/
      // social items, so an exported file round-trips without losing types or country codes.
      {
        key: "phoneLabel",
        label: "Phone Type",
        aliases: ["Phone Label", "phone_label"],
        sample: "Mobile",
        transfer: "import-only",
      },
      {
        key: "phoneCountryCode",
        label: "Phone Country Code",
        aliases: ["Country Code", "phone_country_code"],
        sample: "+92",
        transfer: "import-only",
      },
      {
        key: "emailLabel",
        label: "Email Type",
        aliases: ["Email Label", "email_label"],
        sample: "Personal",
        transfer: "import-only",
      },
      {
        key: "addressLabel",
        label: "Address Type",
        aliases: ["Address Label", "address_label"],
        sample: "Home",
        transfer: "import-only",
      },
      {
        key: "socialPlatform",
        label: "Social Platform",
        aliases: ["socials_platform"],
        sample: "",
        transfer: "import-only",
      },
      {
        key: "socialUrl",
        label: "Social URL",
        aliases: ["Social Link", "socials_url"],
        sample: "",
        transfer: "import-only",
      },
      {
        key: "tag",
        label: "Tag",
        aliases: ["tags", "Category"],
        sample: "Scholar",
        extract: (c) => c.tag || (Array.isArray(c.tags) ? c.tags.join("; ") : ""),
      },
      {
        key: "notes",
        label: "Notes",
        aliases: ["note", "Remarks", "Comments"],
        sample: "Visiting lecturer",
        extract: (c) => c.notes ?? "",
      },
    ],
  });

registerModuleTransferSchema(contactsTransferSchema);
