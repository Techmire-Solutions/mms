import type { z } from "zod";
import { csvImportBodySchema } from "./csvImport.dto.js";
import { studentsTransferSchema } from "../dataTransfer/schemas/studentsTransferSchema.js";
import { sessionsTransferSchema } from "../dataTransfer/schemas/sessionsTransferSchema.js";
import { enrollmentsTransferSchema } from "../dataTransfer/schemas/enrollmentsTransferSchema.js";
import { financeTransferSchema } from "../dataTransfer/schemas/financeTransferSchema.js";
import { accountingTransferSchema } from "../dataTransfer/schemas/accountingTransferSchema.js";
import { questionBankTransferSchema } from "../dataTransfer/schemas/questionBankTransferSchema.js";
import { usersTransferSchema } from "../dataTransfer/schemas/usersTransferSchema.js";

/**
 * Derived from the transfer manifest so the import row shape, template, and
 * export headers share one field catalog.
 */
export const studentImportRowSchema = studentsTransferSchema.importRowSchema;

export const studentsImportBodySchema = csvImportBodySchema(studentImportRowSchema);
export type StudentsImportBody = z.infer<typeof studentsImportBodySchema>;

export const sessionImportRowSchema = sessionsTransferSchema.importRowSchema;
export const sessionsImportBodySchema = csvImportBodySchema(sessionImportRowSchema);
export type SessionsImportBody = z.infer<typeof sessionsImportBodySchema>;

export const enrollmentImportRowSchema = enrollmentsTransferSchema.importRowSchema;
export const enrollmentsImportBodySchema = csvImportBodySchema(enrollmentImportRowSchema);
export type EnrollmentsImportBody = z.infer<typeof enrollmentsImportBodySchema>;

export const userImportRowSchema = usersTransferSchema.importRowSchema;
export const usersImportBodySchema = csvImportBodySchema(userImportRowSchema);
export type UsersImportBody = z.infer<typeof usersImportBodySchema>;

export const questionBankImportRowSchema = questionBankTransferSchema.importRowSchema;
export const questionBankImportBodySchema = csvImportBodySchema(questionBankImportRowSchema);
export type QuestionBankImportBody = z.infer<typeof questionBankImportBodySchema>;

export const accountingImportRowSchema = accountingTransferSchema.importRowSchema;
export const accountingImportBodySchema = csvImportBodySchema(accountingImportRowSchema);
export type AccountingImportBody = z.infer<typeof accountingImportBodySchema>;

export const financeImportRowSchema = financeTransferSchema.importRowSchema;
export const financeImportBodySchema = csvImportBodySchema(financeImportRowSchema);
export type FinanceImportBody = z.infer<typeof financeImportBodySchema>;

export * from "./opsModuleImport.dto.js";
