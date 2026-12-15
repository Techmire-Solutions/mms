/**
 * @file facultyTransferSchema.ts
 * @description Standardized, DRY and symmetric SSOT data transfer schema for Faculty.
 */

import { z } from "zod";
import { isoDateSchema } from "../../core/isoDateSchema.js";
import { FACULTY_STATUS_VALUES } from "../../faculty/facultyTypes.js";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../index.js";

const facultyText = (max: number) => z.string().trim().max(max);
const calendarDate = z.string().trim().pipe(isoDateSchema);

export interface FacultyTransferEntity {
  name: string;
  employeeId: string;
  contactId?: string;
  specialization?: string;
  department?: string;
  designation?: string;
  status?: string;
  qualification?: string;
  employmentStartDate?: string;
  employmentEndDate?: string;
  phone?: string;
  email?: string;
  notes?: string;
  gender?: string;
  dob?: string;
  cnic?: string;
  reportingFacultyName?: string;
  employDesignationStatus?: string;
  profileStatus?: string;
  designationStartDate?: string;
  designationEndDate?: string;
  performanceRating?: string | number;
  userId?: string;
  userEmail?: string;
  userRole?: string;
}

export const facultyTransferSchema: ModuleTransferSchema<FacultyTransferEntity> =
  createModuleTransferSchema<FacultyTransferEntity>({
    moduleId: "faculty",
    entityNounPlural: "faculty members",
    defaultFilename: "faculty.csv",
    duplicateKey: (row) => row.employeeId?.trim().toLowerCase() || null,
    refineImportRow: (row, addIssue) => {
      const legacyJoinDate = (row as unknown as Record<string, unknown>).joinDate;
      if (typeof legacyJoinDate !== "string" || !legacyJoinDate.trim()) return;
      const parsed = calendarDate.safeParse(legacyJoinDate);
      if (!parsed.success) {
        addIssue({
          path: ["joinDate"],
          message: parsed.error.issues[0]?.message ?? "joinDate must be a valid date",
        });
      }
    },
    fields: [
      {
        key: "name",
        label: "Faculty Name",
        aliases: ["Name", "faculty_name", "Full Name"],
        required: true,
        sample: "Shaykh Ahmad",
        extract: (f) => f.name || "",
        validate: facultyText(200),
      },
      {
        key: "employeeId",
        label: "Employee ID",
        aliases: ["employee_id", "employeeid", "Emp ID", "Faculty ID"],
        required: true,
        sample: "FAC-101",
        extract: (f) => f.employeeId || "",
        validate: facultyText(100),
      },
      {
        key: "contactId",
        label: "Contact ID",
        aliases: ["contact_id", "contactid"],
        sample: "CON-001",
        extract: (f) => f.contactId || "",
        validate: facultyText(100),
      },
      {
        key: "department",
        label: "Department",
        aliases: ["dept", "Department Name"],
        sample: "Quranic Sciences",
        extract: (f) => f.department || "",
        validate: facultyText(255),
      },
      {
        key: "designation",
        label: "Designation",
        aliases: ["title", "Job Title", "Role"],
        sample: "Senior Instructor",
        extract: (f) => f.designation || "",
        validate: facultyText(150),
      },
      {
        key: "specialization",
        label: "Specialization",
        aliases: ["field", "Subject"],
        sample: "Tafsir & Hadith",
        extract: (f) => f.specialization || "",
        validate: facultyText(200),
      },
      {
        key: "qualification",
        label: "Qualification",
        aliases: ["degree", "Education"],
        sample: "Dars-e-Nizami; MA Islamic Studies",
        extract: (f) => f.qualification || "",
        validate: facultyText(200),
      },
      {
        key: "status",
        label: "Status",
        aliases: ["Employment Status"],
        sample: "active",
        extract: (f) => f.status || "active",
        validate: z.enum(FACULTY_STATUS_VALUES),
      },
      {
        key: "employmentStartDate",
        label: "Start Date",
        aliases: ["employment_start_date", "join_date", "Join Date", "joindate", "startdate"],
        sample: "2020-09-01",
        extract: (f) => f.employmentStartDate || "",
        validate: calendarDate,
      },
      {
        key: "employmentEndDate",
        label: "End Date",
        aliases: ["employment_end_date", "end_date"],
        sample: "",
        extract: (f) => f.employmentEndDate || "",
        validate: calendarDate,
      },
      {
        key: "phone",
        label: "Phone Number",
        aliases: ["Phone", "phone_number", "Mobile"],
        sample: "+923009876543",
        extract: (f) => f.phone || "",
        parse: (raw) => raw.trim().replace(/^'+/, ""),
        validate: facultyText(50),
      },
      {
        key: "email",
        label: "Email Address",
        aliases: ["Email", "email_address"],
        sample: "ahmad@madrasa.org",
        extract: (f) => f.email || "",
        parse: (raw) => raw.trim().toLowerCase(),
        validate: facultyText(255),
      },
      {
        key: "notes",
        label: "Notes",
        aliases: ["Remarks"],
        sample: "Head of Department",
        extract: (f) => f.notes || "",
        validate: facultyText(2000),
      },
      {
        key: "gender",
        label: "Gender",
        transfer: "export-only",
        extract: (f) => f.gender || "",
      },
      {
        key: "dob",
        label: "Date of Birth",
        transfer: "export-only",
        extract: (f) => f.dob || "",
      },
      {
        key: "cnic",
        label: "CNIC",
        transfer: "export-only",
        extract: (f) => f.cnic || "",
      },
      {
        key: "reportingFacultyName",
        label: "Supervisor",
        transfer: "export-only",
        extract: (f) => f.reportingFacultyName || "",
      },
      {
        key: "employDesignationStatus",
        label: "Designation Status",
        transfer: "export-only",
        extract: (f) => f.employDesignationStatus || "",
      },
      {
        key: "profileStatus",
        label: "Profile Status",
        transfer: "export-only",
        extract: (f) => f.profileStatus || "",
      },
      {
        key: "designationStartDate",
        label: "Designation Start Date",
        transfer: "export-only",
        extract: (f) => f.designationStartDate || "",
      },
      {
        key: "designationEndDate",
        label: "Designation End Date",
        transfer: "export-only",
        extract: (f) => f.designationEndDate || "",
      },
      {
        key: "performanceRating",
        label: "Performance Rating",
        transfer: "export-only",
        extract: (f) => (f.performanceRating != null ? String(f.performanceRating) : ""),
      },
      {
        key: "userId",
        label: "User Account ID",
        transfer: "export-only",
        extract: (f) => f.userId || "",
      },
      {
        key: "userEmail",
        label: "User Account Email",
        transfer: "export-only",
        extract: (f) => f.userEmail || "",
      },
      {
        key: "userRole",
        label: "User Account Role",
        transfer: "export-only",
        extract: (f) => f.userRole || "",
      },
    ],
  });

registerModuleTransferSchema(facultyTransferSchema);
