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

export const studentsTransferSchema: ModuleTransferSchema<StudentTransferEntity> =
  createModuleTransferSchema<StudentTransferEntity>({
    moduleId: "students",
    entityNounPlural: "students",
    defaultFilename: "students.csv",
    duplicateKey: (row) => row.grNumber?.trim().toLowerCase() || null,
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
        required: true,
        sample: "GR-1042",
        extract: (s) => s.grNumber || "",
        validate: studentText(100),
      },
      {
        key: "studentId",
        label: "Student ID",
        aliases: ["student_id", "id_number"],
        sample: "STU-001",
        extract: (s) => s.studentId || "",
        validate: studentText(100),
      },
      {
        key: "gender",
        label: "Gender",
        aliases: ["Sex"],
        sample: "male",
        extract: (s) => s.gender || "",
        validate: studentText(50),
      },
      {
        key: "dob",
        label: "Date of Birth",
        aliases: ["dob", "date_of_birth", "Birth Date"],
        sample: "2010-04-12",
        extract: (s) => s.dob || "",
        validate: studentText(50),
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
        extract: (s) => s.cnic || "",
        validate: studentText(50),
      },
      {
        key: "phone",
        label: "Phone Number",
        aliases: ["Phone", "phone_number", "Mobile"],
        sample: "+923001234567",
        extract: (s) => s.phone || "",
        parse: (raw) => raw.trim().replace(/^'+/, ""),
        validate: studentText(50),
      },
      {
        key: "email",
        label: "Email Address",
        aliases: ["Email", "email_address"],
        sample: "student@madrasa.org",
        extract: (s) => s.email || "",
        parse: (raw) => raw.trim().toLowerCase(),
        validate: studentText(255),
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
        validate: studentText(200),
      },
      {
        key: "motherName",
        label: "Mother Name",
        aliases: ["mother_name", "Mother"],
        sample: "Fatima",
        extract: (s) => s.motherName || "",
        validate: studentText(200),
      },
      {
        key: "guardianName",
        label: "Guardian Name",
        aliases: ["guardian_name", "Guardian"],
        sample: "Husayn ibn Ali",
        extract: (s) => s.guardianName || "",
        validate: studentText(200),
      },
      {
        key: "status",
        label: "Status",
        aliases: ["Enrollment Status"],
        sample: "active",
        extract: (s) => s.status || "active",
        validate: studentText(50),
      },
      {
        key: "registeredDate",
        label: "Registration Date",
        aliases: ["registered_date", "Reg Date"],
        sample: "2024-01-10",
        extract: (s) => s.registeredDate || "",
        validate: studentText(50),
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
        validate: studentText(500),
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
        extract: (s) => (s.discountPct != null ? s.discountPct : ""),
        parse: (raw) => (raw ? Number(raw) : undefined),
        validate: z.number(),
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
