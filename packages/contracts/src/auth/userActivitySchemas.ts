import { z } from "zod";
import { ACTIVITY_ACTION_VALUES } from "./userEntityTypes.js";

export const activityLogSchema = z
  .object({
    id: z.string(),
    userId: z.string(),
    userName: z.string().optional(),
    action: z.enum(ACTIVITY_ACTION_VALUES),
    module: z.string(),
    detail: z.string(),
    ts: z.string(),
    ip: z.string(),
  })
  .strict();

export const activityLogInsertSchema = z
  .object({
    id: z.string().optional(),
    userId: z.string(),
    userName: z.string().optional(),
    action: z.enum(ACTIVITY_ACTION_VALUES),
    module: z.string(),
    detail: z.string().default(""),
    ts: z.string(),
    ip: z.string().default(""),
  })
  .strict();

export type ActivityLog = z.infer<typeof activityLogSchema>;
export type ActivityLogInsert = z.infer<typeof activityLogInsertSchema>;
