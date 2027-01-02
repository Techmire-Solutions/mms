import type { Contact } from "./contactEntityTypes.js";
import { HEADER_FIELD_MAP, normalizeHeaderKey } from "./contactsCsvHeaderMap.js";
import {
  buildBankDetails,
  buildEducation,
  buildExperience,
  buildRelationships,
  buildSkills,
  cleanCell,
  type ParseContactsRowContext,
} from "./contactsCsvRowParser.js";
import { normalizeWhatsAppStatus } from "./contactWhatsAppStatus.js";
import { parseImportDate } from "../dataTransfer/core/importValueParsers.js";

/**
 * Columns of the full Contacts export the flat transfer fields already read (under their own
 * keys) or that an import must not write back: server-owned audit stamps, workspace-local ids
 * and upload URLs, activity history and file attachments. They are accepted silently.
 */
const ACCEPTED_NOT_COPIED = new Set<string>([
  "id",
  "name",
  "firstName",
  "lastName",
  "fatherName",
  "gender",
  "dob",
  "solarDob",
  "lunarDob",
  "cnic",
  "isSyed",
  "avatar",
  "tag",
  "notes",
  "lastCheckedAt",
  "phone_number",
  "phone_label",
  "phone_countryCode",
  "email_address",
  "email_label",
  "address_label",
  "line1",
  "city",
  "state",
  "country",
  "socials_platform",
  "socials_url",
  "relationship_contactId",
  "activity_type",
  "activity_content",
  "activity_date",
  "activity_by",
  "attachment_name",
  "attachment_type",
  "attachment_size",
  "attachment_url",
  "attachment_date",
  "createdAt",
  "updatedAt",
  "createdBy",
  "updatedBy",
]);

/**
 * Per-item detail and profile columns the CSV import copies onto the row (under the export's
 * column id) so `takeContactsExtraImportColumns` can rebuild the nested lists.
 */
export const CONTACTS_EXTRA_IMPORT_KEYS: ReadonlySet<string> = new Set(
  Object.values(HEADER_FIELD_MAP).filter((key) => !ACCEPTED_NOT_COPIED.has(key)),
);

/**
 * Resolves a header the flat Contacts transfer fields do not claim. Every column the Contacts
 * export writes is known, so re-importing an export never lists "unrecognized columns".
 */
export function resolveContactsExtraImportHeader(rawHeader: string): string | null | undefined {
  const key = HEADER_FIELD_MAP[normalizeHeaderKey(rawHeader)];
  if (!key) return undefined;
  return CONTACTS_EXTRA_IMPORT_KEYS.has(key) ? key : null;
}

function hasText(values: readonly (string | undefined)[]): boolean {
  return values.some((value) => typeof value === "string" && value.trim().length > 0);
}

/**
 * Splits the copied export columns off an import row and rebuilds what they describe
 * (education, jobs, skills, relationships, bank accounts, WhatsApp status, AI summary).
 *
 * `detail` returns the per-item cells of a phone/email/address column ("; "-joined, one slot per
 * item) for the caller that builds those items. Collections whose columns are absent or empty
 * are left out, so an import never clears rows the file did not carry.
 */
export function takeContactsExtraImportColumns(row: Record<string, unknown>): {
  fields: Partial<Contact>;
  extraKeys: string[];
  detail: (key: string) => string[];
} {
  const extraKeys = Object.keys(row).filter((key) => CONTACTS_EXTRA_IMPORT_KEYS.has(key));
  const getVal = (key: string): string => {
    const value = row[key];
    return typeof value === "string" ? cleanCell(value) : "";
  };
  const ctx: ParseContactsRowContext = { getVal, hasColumn: (key) => getVal(key).length > 0 };
  const has = (...keys: string[]): boolean => keys.some((key) => ctx.hasColumn?.(key) === true);

  const fields: Partial<Contact> = {};
  const whatsappStatus = normalizeWhatsAppStatus(getVal("whatsappStatus"));
  if (whatsappStatus) fields.whatsappStatus = whatsappStatus;
  const aiSummary = getVal("aiSummary");
  if (aiSummary) fields.aiSummary = aiSummary;

  if (has("education_institution", "education_degree")) {
    const education = buildEducation(ctx).filter((item) =>
      hasText([item.institution, item.degree, item.fieldOfStudy]),
    );
    if (education.length > 0) fields.education = education;
  }
  if (has("experience_title", "experience_organization")) {
    // Spreadsheets re-save dates day-first (01/09/2025): store them as YYYY-MM-DD like Date of Birth.
    const experience = buildExperience(ctx)
      .filter((item) => hasText([item.title, item.organization]))
      .map((item) => ({
        ...item,
        ...(item.startDate ? { startDate: parseImportDate(item.startDate) } : {}),
        ...(item.endDate ? { endDate: parseImportDate(item.endDate) } : {}),
      }));
    if (experience.length > 0) fields.experience = experience;
  }
  if (has("skills_name")) {
    const skills = buildSkills(ctx).filter((item) => hasText([item.name]));
    if (skills.length > 0) fields.skills = skills;
  }
  if (has("relationship_contact", "relationship_type")) {
    // Related-contact ids belong to the exporting workspace: link by name and phone instead.
    // Inferred links are derived by the server from the typed ones: importing them would turn
    // each into a typed link (named by the related id the export wrote) on every re-import.
    const relationships = buildRelationships(ctx)
      .filter((item) => item.inferred !== true && hasText([item.name, item.phone]))
      .map(({ contactId: _contactId, inferred: _inferred, ...item }) => item);
    if (relationships.length > 0) fields.relationshipContacts = relationships;
  }
  if (has("bank_name", "bank_accountTitle", "bank_accountNumber")) {
    const bankDetails = buildBankDetails(ctx).filter((item) =>
      hasText([item.bankName ?? "", item.accountTitle ?? "", item.accountNumber ?? ""]),
    );
    if (bankDetails.length > 0) fields.bankDetails = bankDetails;
  }

  const detail = (key: string): string[] => {
    const value = getVal(key);
    return value ? value.split(";").map((part) => part.trim()) : [];
  };
  return { fields, extraKeys, detail };
}
