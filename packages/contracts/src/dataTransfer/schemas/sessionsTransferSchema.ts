/**
 * @file sessionsTransferSchema.ts
 * @description Standardized, DRY and symmetric SSOT data transfer schema for Sessions.
 */

import { z } from "zod";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../index.js";
import { isoDateOrEmptySchema } from "../../core/isoDateSchema.js";
import { sessionStatusSchema } from "../../sessions/sessionTransitions.js";

export interface SessionTransferEntity {
  name?: string;
  type?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  duration?: string;
  baseFee?: string | number;
  currency?: string;
  capacity?: number | string;
  description?: string;
  notes?: string;
  classes?: ReadonlyArray<{ name?: string; maxStudents?: number; enrolled?: number }>;
  faculty?: ReadonlyArray<{ facultyId?: string; facultyName?: string }>;
}

const sessionText = (max: number) => z.string().trim().max(max);

export const sessionsTransferSchema: ModuleTransferSchema<SessionTransferEntity> =
  createModuleTransferSchema<SessionTransferEntity>({
    moduleId: "sessions",
    entityNounPlural: "records",
    defaultFilename: "records.csv",
    fields: [
      {
        key: "name",
        label: "Name",
        aliases: ["Session Name", "Name", "session_name", "Title"],
        required: true,
        sample: "Academic Year 2024-2025",
        extract: (s) => s.name || "",
        validate: sessionText(200),
      },
      {
        key: "type",
        label: "Type",
        aliases: ["Session Type", "type", "session_type", "Kind"],
        required: true,
        sample: "regular",
        extract: (s) => s.type || "",
        validate: sessionText(100),
      },
      {
        key: "status",
        label: "Status",
        aliases: ["Session Status"],
        sample: "active",
        extract: (s) => s.status || "active",
        validate: sessionStatusSchema,
      },
      {
        key: "startDate",
        label: "Start Date",
        aliases: ["start_date", "Beginning"],
        sample: "2024-08-15",
        extract: (s) => s.startDate || "",
        validate: isoDateOrEmptySchema,
      },
      {
        key: "endDate",
        label: "End Date",
        aliases: ["end_date", "Ending"],
        sample: "2025-06-30",
        extract: (s) => s.endDate || "",
        validate: isoDateOrEmptySchema,
      },
      {
        key: "duration",
        label: "Duration",
        aliases: ["length", "Period"],
        sample: "10 months",
        extract: (s) => {
          const start = s.startDate || "";
          const end = s.endDate || "";
          return start && end ? `${start} → ${end}` : start || end;
        },
        validate: sessionText(100),
      },
      {
        key: "baseFee",
        label: "Base Fee",
        aliases: ["base_fee", "Fee", "Tuition"],
        sample: "15000",
        extract: (s) => (s.baseFee != null ? String(s.baseFee) : ""),
        validate: z.union([z.string(), z.number()]),
      },
      {
        key: "currency",
        label: "Currency",
        aliases: ["curr"],
        sample: "PKR",
        extract: (s) => s.currency || "PKR",
        validate: sessionText(10),
      },
      {
        key: "capacity",
        label: "Capacity",
        aliases: ["max_students", "Seats"],
        sample: 120,
        extract: (s) =>
          String((s.classes ?? []).reduce((sum, cls) => sum + (cls.maxStudents ?? 0), 0)),
        parse: (raw) => (raw ? Number(raw) : undefined),
        validate: z.union([z.number(), z.string()]),
      },
      {
        key: "description",
        label: "Description",
        aliases: ["details", "Summary"],
        sample: "Annual primary madrasa program",
        extract: (s) => s.description || "",
        validate: sessionText(2000),
      },
      {
        key: "notes",
        label: "Notes",
        aliases: ["Remarks"],
        sample: "Subsidized boarding available",
        extract: (s) => s.notes || "",
        validate: sessionText(2000),
        transfer: "import-only",
      },
      {
        key: "enrolled",
        label: "Enrolled Students",
        transfer: "export-only",
        extract: (s) =>
          String((s.classes ?? []).reduce((sum, cls) => sum + (cls.enrolled ?? 0), 0)),
      },
      {
        key: "classesCount",
        label: "Classes Count",
        transfer: "export-only",
        extract: (s) => String((s.classes ?? []).length),
      },
      {
        key: "classNames",
        label: "Classes",
        transfer: "export-only",
        extract: (s) =>
          (s.classes ?? [])
            .map((cls) => cls.name)
            .filter((name): name is string => Boolean(name))
            .join("; "),
      },
      {
        key: "facultyCount",
        label: "Faculty Count",
        transfer: "export-only",
        extract: (s) => String((s.faculty ?? []).length),
      },
      {
        key: "facultyNames",
        label: "Assigned Faculty",
        transfer: "export-only",
        extract: (s) =>
          (s.faculty ?? [])
            .map((member) => member.facultyName || member.facultyId)
            .filter((name): name is string => Boolean(name))
            .join("; "),
      },
    ],
  });

registerModuleTransferSchema(sessionsTransferSchema);
