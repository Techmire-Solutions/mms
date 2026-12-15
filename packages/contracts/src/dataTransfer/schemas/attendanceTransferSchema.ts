/**
 * @file attendanceTransferSchema.ts
 * @description Standardized, DRY and symmetric SSOT data transfer schema for Attendance.
 */

import { z } from "zod";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../index.js";

const attendanceText = (max: number) => z.string().trim().max(max);

export interface AttendanceTransferEntity {
  date: string;
  personName: string;
  personType?: string;
  sessionName?: string;
  className?: string;
  status: string;
  notes?: string;
  studentName?: string;
  studentId?: string;
  rollNo?: string;
  timeIn?: string;
  timeOut?: string;
  classId?: string;
  sectionId?: string;
  markedBy?: string;
}

export const attendanceTransferSchema: ModuleTransferSchema<AttendanceTransferEntity> =
  createModuleTransferSchema<AttendanceTransferEntity>({
    moduleId: "attendance",
    entityNounPlural: "attendance records",
    defaultFilename: "attendance.csv",
    fields: [
      {
        key: "date",
        label: "Attendance Date",
        aliases: ["date", "Date", "Day"],
        required: true,
        sample: "2024-09-02",
        extract: (a) => a.date || "",
        validate: attendanceText(50),
      },
      {
        key: "personName",
        label: "Person Name",
        aliases: ["student_name", "Student", "Member", "Name"],
        required: true,
        sample: "Ali ibn Husayn",
        extract: (a) => a.personName || "",
        validate: attendanceText(200),
        transfer: "import-only",
      },
      {
        key: "personType",
        label: "Person Type",
        aliases: ["role", "Type"],
        sample: "student",
        extract: (a) => a.personType || "student",
        validate: attendanceText(50),
        transfer: "import-only",
      },
      {
        key: "sessionName",
        label: "Session",
        aliases: ["session", "Academic Year"],
        sample: "Academic Year 2024-2025",
        extract: (a) => a.sessionName || "",
        validate: attendanceText(200),
      },
      {
        key: "className",
        label: "Class / Section",
        aliases: ["class", "Section"],
        sample: "Hifz Section A",
        extract: (a) => a.className || "",
        validate: attendanceText(200),
        transfer: "import-only",
      },
      {
        key: "status",
        label: "Status",
        aliases: ["attendance_status", "State"],
        required: true,
        sample: "present",
        extract: (a) => a.status || "present",
        validate: attendanceText(50),
      },
      {
        key: "notes",
        label: "Excuse / Notes",
        aliases: ["remarks", "Reason", "Notes"],
        sample: "Attended on time",
        extract: (a) => a.notes || "",
        validate: attendanceText(2000),
      },
      {
        key: "studentName",
        label: "Student",
        aliases: ["student_name"],
        transfer: "export-only",
        extract: (a) => a.studentName || "",
      },
      {
        key: "studentId",
        label: "Student ID",
        aliases: ["student_id"],
        transfer: "export-only",
        extract: (a) => a.studentId || "",
      },
      {
        key: "rollNo",
        label: "Roll No",
        aliases: ["roll_no"],
        transfer: "export-only",
        extract: (a) => a.rollNo || "",
      },
      {
        key: "timeIn",
        label: "Time In",
        aliases: ["time_in"],
        transfer: "export-only",
        extract: (a) => a.timeIn || "",
      },
      {
        key: "timeOut",
        label: "Time Out",
        aliases: ["time_out"],
        transfer: "export-only",
        extract: (a) => a.timeOut || "",
      },
      {
        key: "classId",
        label: "Class",
        aliases: ["class_id"],
        transfer: "export-only",
        extract: (a) => a.classId || "",
      },
      {
        key: "sectionId",
        label: "Section",
        aliases: ["section_id"],
        transfer: "export-only",
        extract: (a) => a.sectionId || "",
      },
      {
        key: "markedBy",
        label: "Marked By",
        transfer: "export-only",
        extract: (a) => a.markedBy || "",
      },
    ],
  });

registerModuleTransferSchema(attendanceTransferSchema);
