/**
 * @file academicCalendarTransferSchema.ts
 * @description Standardized, DRY and symmetric SSOT data-transfer schema for the Attendance
 * academic calendar (holidays / make-up days / exam periods / events).
 */
import { z } from "zod";
import { isoDateSchema } from "../../core/isoDateSchema.js";
import {
  ACADEMIC_CALENDAR_EVENT_KINDS,
  ACADEMIC_CALENDAR_SCOPES,
  type AcademicCalendarEventKind,
  type AcademicCalendarScope,
} from "../../attendance/academicCalendarConstants.js";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../index.js";

const optionalId = z
  .string()
  .trim()
  .max(64)
  .nullish()
  .transform((value) => (value ? value : null));

const optionalNotes = z
  .string()
  .trim()
  .max(1000)
  .nullish()
  .transform((value) => (value ? value : null));

export interface AcademicCalendarTransferEntity {
  title: string;
  kind: AcademicCalendarEventKind;
  startOn: string;
  endOn: string;
  scope: AcademicCalendarScope;
  sessionId?: string | null;
  classId?: string | null;
  sectionId?: string | null;
  notes?: string | null;
}

export const academicCalendarTransferSchema: ModuleTransferSchema<AcademicCalendarTransferEntity> =
  createModuleTransferSchema<AcademicCalendarTransferEntity>({
    moduleId: "attendance-calendar",
    entityNounPlural: "academic calendar events",
    defaultFilename: "academic-calendar.csv",
    strictImport: true,
    refineImportRow: (row, addIssue) => {
      const value = row as unknown as Partial<AcademicCalendarTransferEntity>;
      const startOn = value.startOn ?? "";
      const endOn = value.endOn ?? "";
      if (startOn && endOn && endOn < startOn) {
        addIssue({ path: ["endOn"], message: "End date must be on or after the start date" });
      }
      const scope = value.scope ?? "workspace";
      if (scope !== "workspace" && !value.sessionId) {
        addIssue({ path: ["sessionId"], message: "Session is required" });
      }
      if ((scope === "class" || scope === "section") && !value.classId) {
        addIssue({ path: ["classId"], message: "Class is required" });
      }
      if (scope === "section" && !value.sectionId) {
        addIssue({ path: ["sectionId"], message: "Section is required" });
      }
    },
    fields: [
      {
        key: "title",
        label: "Event Title",
        required: true,
        importRequired: true,
        sample: "Eid al-Fitr Holiday",
        extract: (e) => e.title || "",
        validate: z.string().trim().min(1, "Title is required").max(150),
      },
      {
        key: "kind",
        label: "Event Kind",
        required: true,
        importRequired: true,
        sample: "holiday",
        extract: (e) => e.kind || "",
        validate: z.enum(ACADEMIC_CALENDAR_EVENT_KINDS),
      },
      {
        key: "startOn",
        label: "Start Date",
        required: true,
        importRequired: true,
        sample: "2025-03-30",
        extract: (e) => e.startOn || "",
        validate: isoDateSchema,
      },
      {
        key: "endOn",
        label: "End Date",
        required: true,
        importRequired: true,
        sample: "2025-04-01",
        extract: (e) => e.endOn || "",
        validate: isoDateSchema,
      },
      {
        key: "scope",
        label: "Scope",
        required: true,
        importRequired: true,
        sample: "workspace",
        extract: (e) => e.scope || "workspace",
        validate: z.enum(ACADEMIC_CALENDAR_SCOPES).default("workspace"),
      },
      {
        key: "sessionId",
        label: "Session ID",
        sample: "",
        extract: (e) => e.sessionId || "",
        validate: optionalId,
      },
      {
        key: "classId",
        label: "Class ID",
        sample: "",
        extract: (e) => e.classId || "",
        validate: optionalId,
      },
      {
        key: "sectionId",
        label: "Section ID",
        sample: "",
        extract: (e) => e.sectionId || "",
        validate: optionalId,
      },
      {
        key: "notes",
        label: "Notes",
        sample: "",
        extract: (e) => e.notes || "",
        validate: optionalNotes,
      },
    ],
  });

registerModuleTransferSchema(academicCalendarTransferSchema);
