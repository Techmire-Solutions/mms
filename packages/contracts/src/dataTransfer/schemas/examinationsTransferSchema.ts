/**
 * @file examinationsTransferSchema.ts
 * @description Standardized, DRY and symmetric SSOT data transfer schema for Examinations.
 */

import { z } from "zod";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../index.js";

const examText = (max: number) => z.string().trim().max(max);

export interface ExaminationTransferEntity {
  title: string;
  subject?: string;
  examDate?: string;
  totalMarks?: number;
  passingMarks?: number;
  className?: string;
  status?: string;
  notes?: string;
  classIds?: string[];
  resultsFinalizedAt?: string | null;
}

export const examinationsTransferSchema: ModuleTransferSchema<ExaminationTransferEntity> =
  createModuleTransferSchema<ExaminationTransferEntity>({
    moduleId: "examinations",
    entityNounPlural: "examinations",
    defaultFilename: "examinations.csv",
    fields: [
      {
        key: "title",
        label: "Examination Title",
        aliases: ["exam_title", "Exam Name", "Title"],
        required: true,
        sample: "Midterm Evaluation 2024",
        extract: (e) => e.title || "",
        validate: examText(200),
      },
      {
        key: "subject",
        label: "Subject",
        aliases: ["course", "Discipline"],
        sample: "Tajweed Rules",
        extract: (e) => e.subject || "",
        validate: examText(200),
      },
      {
        key: "examDate",
        label: "Examination Date",
        aliases: ["date", "Schedule"],
        sample: "2024-11-15",
        extract: (e) => e.examDate || "",
        validate: examText(50),
      },
      {
        key: "totalMarks",
        label: "Total Marks",
        aliases: ["max_marks", "Total"],
        sample: 100,
        extract: (e) => (e.totalMarks != null ? String(e.totalMarks) : "100"),
        parse: (raw) => (raw ? Number(raw) : undefined),
        validate: z.union([z.string(), z.number()]),
      },
      {
        key: "passingMarks",
        label: "Passing Marks",
        aliases: ["pass_marks", "Pass Mark"],
        sample: 50,
        extract: (e) => (e.passingMarks != null ? String(e.passingMarks) : "50"),
        parse: (raw) => (raw ? Number(raw) : undefined),
        validate: z.union([z.string(), z.number()]),
      },
      {
        key: "className",
        label: "Class",
        aliases: ["class", "section", "Class Name"],
        required: true,
        sample: "Class 5 - A",
        extract: (e) => e.className || "",
        validate: examText(255),
      },
      {
        key: "status",
        label: "Status",
        aliases: ["Exam Status"],
        sample: "scheduled",
        extract: (e) => e.status || "scheduled",
        validate: examText(50),
      },
      {
        key: "notes",
        label: "Notes / Guidelines",
        aliases: ["instructions", "Remarks"],
        sample: "Oral evaluation in room 302",
        extract: (e) => e.notes || "",
        validate: examText(2000),
      },
      {
        key: "classes",
        label: "Classes",
        transfer: "export-only",
        extract: (e) => (e.classIds ?? []).join(" | "),
      },
      {
        key: "resultsFinalizedAt",
        label: "Results Published At",
        transfer: "export-only",
        extract: (e) => e.resultsFinalizedAt || "",
      },
    ],
  });

registerModuleTransferSchema(examinationsTransferSchema);
