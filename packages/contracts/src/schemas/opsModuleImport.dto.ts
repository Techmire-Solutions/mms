import { z } from "zod";
import { csvImportBodySchema, sourceRowOffsetSchema } from "./csvImport.dto.js";
import { tasksTransferSchema } from "../dataTransfer/schemas/tasksTransferSchema.js";
import { examinationsTransferSchema } from "../dataTransfer/schemas/examinationsTransferSchema.js";
import { hasanatTransferSchema } from "../dataTransfer/schemas/hasanatTransferSchema.js";
import { attendanceTransferSchema } from "../dataTransfer/schemas/attendanceTransferSchema.js";
import { messagingTransferSchema } from "../dataTransfer/schemas/messagingTransferSchema.js";
import { obligationsTransferSchema } from "../dataTransfer/schemas/obligationsTransferSchema.js";
import { examinationsMarksTransferSchema } from "../dataTransfer/schemas/examinationsMarksTransferSchema.js";

export const attendanceImportRowSchema = attendanceTransferSchema.importRowSchema;
export const attendanceImportBodySchema = csvImportBodySchema(attendanceImportRowSchema);
export type AttendanceImportBody = z.infer<typeof attendanceImportBodySchema>;

export const examinationsImportRowSchema = examinationsTransferSchema.importRowSchema;
export const examinationsImportBodySchema = csvImportBodySchema(examinationsImportRowSchema);
export type ExaminationsImportBody = z.infer<typeof examinationsImportBodySchema>;

/** One row of a marks import: a roll number resolved against the exam's own roster. */
export const examMarksImportRowSchema = examinationsMarksTransferSchema.importRowSchema;

export const examMarksImportBodySchema = z
  .object({
    rows: z.array(examMarksImportRowSchema).min(1).max(5_000),
    label: z.string().trim().max(300).optional(),
    idempotencyKey: z.string().trim().min(8).max(200).optional(),
    sourceRowOffset: sourceRowOffsetSchema,
  })
  .strict();

export type ExamMarksImportRow = z.infer<typeof examMarksImportRowSchema>;
export type ExamMarksImportBody = z.infer<typeof examMarksImportBodySchema>;

export const hasanatImportRowSchema = hasanatTransferSchema.importRowSchema;
export const hasanatImportBodySchema = csvImportBodySchema(hasanatImportRowSchema);
export type HasanatImportBody = z.infer<typeof hasanatImportBodySchema>;

/**
 * One obligation **receipt** row — the document the import dialog actually asks for.
 *
 * This schema used to be a copy of the tasks blueprint: `title`, `status` and `dueDate` (an
 * obligation receipt has none of those), no receipt fields required, and `.passthrough()` so a real
 * row passed unvalidated. The dialog builds its columns from `obligationsTransferSchema` (the SSOT),
 * so the two disagreed and the endpoint validated the wrong document (audit T5).
 *
 * The field set and its requiredness now mirror the SSOT transfer schema exactly, so a file the
 * dialog generates is a file this schema accepts — and the invented fields are rejected as unknown
 * keys instead of being silently carried.
 */
export const obligationsImportRowSchema = obligationsTransferSchema.importRowSchema;
export const obligationsImportBodySchema = csvImportBodySchema(obligationsImportRowSchema);
export type ObligationsImportBody = z.infer<typeof obligationsImportBodySchema>;

export const tasksImportRowSchema = tasksTransferSchema.importRowSchema;
export const tasksImportBodySchema = csvImportBodySchema(tasksImportRowSchema);
export type TasksImportBody = z.infer<typeof tasksImportBodySchema>;

export const messagingImportRowSchema = messagingTransferSchema.importRowSchema;
export const messagingImportBodySchema = csvImportBodySchema(messagingImportRowSchema);
export type MessagingImportBody = z.infer<typeof messagingImportBodySchema>;
