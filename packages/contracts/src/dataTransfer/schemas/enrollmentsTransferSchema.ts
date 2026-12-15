/**
 * @file enrollmentsTransferSchema.ts
 * @description Standardized, DRY and symmetric SSOT data transfer schema for Enrollments.
 */

import { z } from "zod";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../index.js";

const enrollmentText = (max: number) => z.string().trim().max(max);
const enrollmentDateText = z
  .string()
  .trim()
  .refine((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value), {
    message: "enrolledDate must be YYYY-MM-DD",
  });

export interface EnrollmentTransferEntity {
  studentName: string;
  studentId?: string;
  sessionName: string;
  sessionId?: string;
  className?: string;
  classId?: string;
  sectionId?: string;
  enrolledDate?: string;
  baseFee?: string | number;
  discountType?: string;
  discountLabel?: string;
  discountPct?: number;
  discountAmt?: string | number;
  finalFee?: string | number;
  status?: string;
  paymentStatus?: string;
  invoiceId?: string;
  notes?: string;
  timelineCount?: string;
  timelineSummary?: string;
}

export const enrollmentsTransferSchema: ModuleTransferSchema<EnrollmentTransferEntity> =
  createModuleTransferSchema<EnrollmentTransferEntity>({
    moduleId: "enrollments",
    entityNounPlural: "enrollments",
    defaultFilename: "enrollments.csv",
    refineImportRow: (row, addIssue) => {
      const value = (key: keyof EnrollmentTransferEntity) => {
        const entry = (row as unknown as Record<string, unknown>)[key];
        return typeof entry === "string" ? entry.trim() : "";
      };
      if (!value("studentId") && !value("studentName")) {
        addIssue({ message: "studentId or studentName is required", path: ["studentId"] });
      }
      if (!value("sessionId") && !value("sessionName")) {
        addIssue({ message: "sessionId or sessionName is required", path: ["sessionId"] });
      }
      if (!value("classId") && !value("className")) {
        addIssue({ message: "classId or className is required", path: ["classId"] });
      }
      const enrolledDate = value("enrolledDate");
      if (enrolledDate && !/^\d{4}-\d{2}-\d{2}$/.test(enrolledDate)) {
        addIssue({ message: "enrolledDate must be YYYY-MM-DD", path: ["enrolledDate"] });
      }
    },
    fields: [
      {
        key: "studentName",
        label: "Student Name",
        aliases: ["student", "Student", "Student Full Name"],
        required: true,
        sample: "Ali ibn Husayn",
        extract: (e) => e.studentName || "",
        validate: enrollmentText(200),
      },
      {
        key: "studentId",
        label: "Student ID",
        aliases: ["student_id", "GR Number", "GR"],
        sample: "GR-1042",
        extract: (e) => e.studentId || "",
        validate: enrollmentText(100),
      },
      {
        key: "sessionName",
        label: "Session Name",
        aliases: ["session", "Session", "Academic Session"],
        required: true,
        sample: "Academic Year 2024-2025",
        extract: (e) => e.sessionName || "",
        validate: enrollmentText(200),
      },
      {
        key: "sessionId",
        label: "Session ID",
        aliases: ["session_id"],
        sample: "SES-01",
        extract: (e) => e.sessionId || "",
        validate: enrollmentText(100),
      },
      {
        key: "className",
        label: "Class Name",
        aliases: ["class", "Class", "Section"],
        sample: "Hifz Section A",
        extract: (e) => e.className || "",
        validate: enrollmentText(200),
      },
      {
        key: "classId",
        label: "Class ID",
        aliases: ["class_id"],
        sample: "CLS-01",
        extract: (e) => e.classId || "",
        validate: enrollmentText(100),
      },
      {
        key: "sectionId",
        label: "Section ID",
        aliases: ["section_id"],
        sample: "SEC-01",
        transfer: "import-only",
        validate: enrollmentText(100),
      },
      {
        key: "enrolledDate",
        label: "Enrolled Date",
        aliases: ["enrolled_date", "Admission Date"],
        sample: "2024-08-20",
        extract: (e) => e.enrolledDate || "",
        validate: enrollmentDateText,
      },
      {
        key: "baseFee",
        label: "Base Fee",
        aliases: ["base_fee", "Fee"],
        sample: "15000",
        extract: (e) => (e.baseFee != null ? String(e.baseFee) : ""),
        validate: z.union([z.string(), z.number()]),
      },
      {
        key: "discountType",
        label: "Discount Type",
        aliases: ["discount_type", "Concession"],
        sample: "Need-based",
        extract: (e) => e.discountType || "",
        validate: enrollmentText(100),
      },
      {
        key: "discountLabel",
        label: "Discount Label",
        transfer: "export-only",
        extract: (e) => e.discountLabel || "",
      },
      {
        key: "discountPct",
        label: "Discount %",
        aliases: ["discount_pct"],
        sample: 10,
        extract: (e) => (e.discountPct != null ? String(e.discountPct) : ""),
        parse: (raw) => (raw ? Number(raw) : undefined),
        validate: z.number(),
      },
      {
        key: "discountAmt",
        label: "Discount Amount",
        transfer: "export-only",
        extract: (e) => (e.discountAmt != null ? String(e.discountAmt) : ""),
      },
      {
        key: "finalFee",
        label: "Final Fee",
        aliases: ["final_fee", "Payable"],
        sample: "13500",
        extract: (e) => (e.finalFee != null ? String(e.finalFee) : ""),
        validate: z.union([z.string(), z.number()]),
      },
      {
        key: "status",
        label: "Status",
        aliases: ["Enrollment Status"],
        sample: "enrolled",
        extract: (e) => e.status || "enrolled",
        validate: enrollmentText(50),
      },
      {
        key: "paymentStatus",
        label: "Payment Status",
        aliases: ["payment_status", "Billing Status"],
        sample: "paid",
        extract: (e) => e.paymentStatus || "unpaid",
        validate: enrollmentText(50),
      },
      {
        key: "invoiceId",
        label: "Invoice ID",
        transfer: "export-only",
        extract: (e) => e.invoiceId || "",
      },
      {
        key: "notes",
        label: "Notes",
        aliases: ["Remarks"],
        sample: "On-time enrollment",
        extract: (e) => e.notes || "",
        validate: enrollmentText(2000),
      },
      {
        key: "timelineCount",
        label: "Timeline Events",
        transfer: "export-only",
        extract: (e) => e.timelineCount || "",
      },
      {
        key: "timelineSummary",
        label: "Timeline Summary",
        transfer: "export-only",
        extract: (e) => e.timelineSummary || "",
      },
    ],
  });

registerModuleTransferSchema(enrollmentsTransferSchema);
