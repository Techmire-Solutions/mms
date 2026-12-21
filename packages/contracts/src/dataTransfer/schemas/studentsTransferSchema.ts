/**
 * @file studentsTransferSchema.ts
 * @description Standardized, DRY and symmetric SSOT data transfer schema for Students.
 */

import { z } from "zod";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../index.js";
import {
  IMPORT_DATE_FORMAT_HINT,
  importChoiceSchema,
  importDateSchema,
  importEmailSchema,
  importPercentSchema,
  parseImportChoice,
  parseImportDate,
  parseImportPercent,
} from "../core/importValueParsers.js";
import { STUDENT_STATUS_VALUES } from "../../students/studentTypes.js";
import { GENDERS } from "../../contacts/contactPreferenceConstants.js";
import { primaryResponsibleAdultDisplayName } from "../../students/studentGuardianFromContacts.js";

export interface StudentTransferEntity {
  name?: string;
  grNumber?: string;
  studentId?: string;
  gender?: string;
  dob?: string;
  solarDob?: string;
  lunarDob?: string;
  phone?: string;
  email?: string;
  city?: string;
  cnic?: string;
  fatherName?: string;
  motherName?: string;
  guardianName?: string;
  status?: string;
  registeredDate?: string;
  enrollmentDate?: string;
  registrationType?: string;
  enrolledSessions?: string | string[];
  discountType?: string;
  discountPct?: number;
  notes?: string;
}

const studentText = (max: number) => z.string().trim().max(max);

/**
 * Columns the Students export writes but an import cannot apply (guardians are linked contacts,
 * enrollments belong to the Enrollments module). A re-imported export carries them, so they are
 * accepted silently instead of being reported as unknown columns.
 */
const EXPORT_ONLY_IMPORT_HEADERS = new Set(
  [
    "Solar DOB",
    "Lunar DOB",
    "Enrollment Date",
    "Registration Type",
    "Father Name",
    "Mother Name",
    "Guardian Name",
    "Enrolled Sessions",
    "Sessions",
    "Parents",
  ].map((header) => header.toLowerCase()),
);

export const studentsTransferSchema: ModuleTransferSchema<StudentTransferEntity> =
  createModuleTransferSchema<StudentTransferEntity>({
    moduleId: "students",
    entityNounPlural: "students",
    defaultFilename: "students.csv",
    duplicateKey: (row) => row.grNumber?.trim().toLowerCase() || null,
    resolveExtraImportHeader: (header) =>
      EXPORT_ONLY_IMPORT_HEADERS.has(header.trim().toLowerCase()) ? null : undefined,
    fields: [
      {
        key: "name",
        label: "Student Name",
        aliases: ["Name", "Student", "student_name", "Full Name"],
        required: true,
        sample: "Ali ibn Husayn",
        extract: (s) => s.name || "",
        validate: studentText(200),
      },
      {
        key: "grNumber",
        label: "GR Number",
        aliases: ["gr_number", "GR", "grNo", "General Register"],
        // Blank GR numbers are generated from the Students Setup sequence on import.
        sample: "1042-2024",
        format: "Leave blank to auto-generate; must be unique",
        extract: (s) => s.grNumber || "",
        validate: studentText(100),
      },
      {
        key: "studentId",
        label: "Student ID",
        aliases: ["student_id", "id_number"],
        sample: "STU-001",
        format: "Optional; must be unique",
        extract: (s) => s.studentId || "",
        validate: studentText(100),
      },
      {
        key: "gender",
        label: "Gender",
        aliases: ["Sex"],
        sample: "male",
        format: GENDERS.join(" or "),
        extract: (s) => s.gender || "",
        parse: parseImportChoice,
        validate: importChoiceSchema(GENDERS),
      },
      {
        key: "dob",
        label: "Date of Birth",
        aliases: ["dob", "date_of_birth", "Birth Date"],
        sample: "2010-04-12",
        format: IMPORT_DATE_FORMAT_HINT,
        extract: (s) => s.dob || "",
        parse: parseImportDate,
        validate: importDateSchema,
      },
      {
        key: "solarDob",
        label: "Solar DOB",
        aliases: ["solar_dob", "Solar Date of Birth"],
        sample: "2010-04-12",
        extract: (s) => (s.solarDob ? String(s.solarDob) : s.dob || ""),
        transfer: "export-only",
      },
      {
        key: "lunarDob",
        label: "Lunar DOB",
        aliases: ["lunar_dob", "Lunar Date of Birth"],
        sample: "1431-05-27",
        extract: (s) => (s.lunarDob ? String(s.lunarDob) : ""),
        transfer: "export-only",
      },
      {
        key: "cnic",
        label: "National ID / B-Form",
        aliases: ["CNIC", "cnic", "b_form", "B-Form"],
        sample: "42101-5544332-1",
        format: "13 digits, dashes optional (42101-5544332-1)",
        extract: (s) => s.cnic || "",
        validate: studentText(50),
      },
      {
        key: "phone",
        label: "Phone Number",
        aliases: ["Phone", "phone_number", "Mobile"],
        sample: "+923001234567",
        format: "International format with country code (+923001234567)",
        extract: (s) => s.phone || "",
        parse: (raw) => raw.trim().replace(/^'+/, ""),
        validate: studentText(50),
      },
      {
        key: "email",
        label: "Email Address",
        aliases: ["Email", "email_address"],
        sample: "student@madrasa.org",
        format: "name@example.com",
        extract: (s) => s.email || "",
        parse: (raw) => raw.trim().toLowerCase(),
        validate: importEmailSchema,
      },
      {
        key: "city",
        label: "City",
        aliases: ["Town"],
        sample: "Najaf",
        extract: (s) => s.city || "",
        validate: studentText(100),
      },
      {
        key: "fatherName",
        label: "Father Name",
        aliases: ["father_name", "Father"],
        sample: "Husayn ibn Ali",
        extract: (s) => s.fatherName || "",
        transfer: "export-only",
      },
      {
        key: "motherName",
        label: "Mother Name",
        aliases: ["mother_name", "Mother"],
        sample: "Fatima",
        extract: (s) => s.motherName || "",
        transfer: "export-only",
      },
      {
        key: "guardianName",
        label: "Guardian Name",
        aliases: ["guardian_name", "Guardian"],
        sample: "Husayn ibn Ali",
        extract: (s) => s.guardianName || "",
        transfer: "export-only",
      },
      {
        key: "status",
        label: "Status",
        aliases: ["Enrollment Status"],
        sample: "active",
        format: `${STUDENT_STATUS_VALUES.join(", ")} (blank = active)`,
        extract: (s) => s.status || "active",
        parse: parseImportChoice,
        validate: importChoiceSchema(STUDENT_STATUS_VALUES),
      },
      {
        key: "registeredDate",
        label: "Registration Date",
        aliases: ["registered_date", "Reg Date"],
        sample: "2024-01-10",
        format: `${IMPORT_DATE_FORMAT_HINT}; blank = today`,
        extract: (s) => s.registeredDate || "",
        parse: parseImportDate,
        validate: importDateSchema,
      },
      {
        key: "enrollmentDate",
        label: "Enrollment Date",
        aliases: ["enrollment_date"],
        sample: "2024-01-15",
        extract: (s) => s.enrollmentDate || "",
        transfer: "export-only",
      },
      {
        key: "registrationType",
        label: "Registration Type",
        aliases: ["registration_type"],
        sample: "New",
        extract: (s) => s.registrationType || "",
        transfer: "export-only",
      },
      {
        key: "enrolledSessions",
        label: "Enrolled Sessions",
        aliases: ["enrolled_sessions", "Sessions"],
        sample: "Spring 2024; Quranic Studies",
        extract: (s) =>
          Array.isArray(s.enrolledSessions)
            ? s.enrolledSessions.filter(Boolean).join("; ")
            : s.enrolledSessions || "",
        transfer: "export-only",
      },
      {
        key: "sessions",
        label: "Sessions",
        transfer: "export-only",
        extract: (s) =>
          Array.isArray(s.enrolledSessions)
            ? s.enrolledSessions.filter(Boolean).join("; ")
            : s.enrolledSessions || "",
      },
      {
        key: "discountType",
        label: "Discount Type",
        aliases: ["discount_type", "Fee Concession"],
        sample: "Need-based",
        extract: (s) => s.discountType || "",
        validate: studentText(100),
      },
      {
        key: "parents",
        label: "Parents",
        aliases: ["parent"],
        transfer: "export-only",
        extract: (s) => primaryResponsibleAdultDisplayName(s),
      },
      {
        key: "discountPct",
        label: "Discount %",
        aliases: ["discount_pct", "Discount Percentage"],
        sample: 10,
        format: "Number from 0 to 100",
        extract: (s) => (s.discountPct != null ? s.discountPct : ""),
        parse: parseImportPercent,
        validate: importPercentSchema,
      },
      {
        key: "notes",
        label: "Notes",
        aliases: ["Remarks", "Comments"],
        sample: "Enrolled under scholar sponsorship",
        extract: (s) => s.notes || "",
        validate: studentText(2000),
      },
    ],
  });

registerModuleTransferSchema(studentsTransferSchema);
