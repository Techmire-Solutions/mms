import { z } from "zod";

/**
 * Session message audiences: the three cohorts a session can message in bulk.
 *
 * - `faculty`  — everyone on the session's Faculty tab (active assignments).
 * - `students` — every live (seat-holding) enrollment of the session.
 * - `teachers` — faculty actually assigned to teach the session: class teachers, section
 *   staff assignments (class/subject/assistant) and timetable period teachers/assistants.
 */
export const SESSION_MESSAGE_AUDIENCES = ["faculty", "students", "teachers"] as const;
export type SessionMessageAudience = (typeof SESSION_MESSAGE_AUDIENCES)[number];

export const sessionMessageAudienceSchema = z.enum(SESSION_MESSAGE_AUDIENCES);

/** Lean recipient (contact id + primary phone/email) consumed by the messaging composer. */
export const sessionMessageRecipientSchema = z
  .object({
    id: z.union([z.string(), z.number()]),
    name: z.string(),
    phone: z.string(),
    email: z.string().optional(),
  })
  .strict();
export type SessionMessageRecipient = z.infer<typeof sessionMessageRecipientSchema>;

export const sessionMessageRecipientsQuerySchema = z
  .object({ audience: sessionMessageAudienceSchema })
  .strict();
export type SessionMessageRecipientsQuery = z.infer<typeof sessionMessageRecipientsQuerySchema>;

export const sessionMessageRecipientsResponseSchema = z
  .object({
    audience: sessionMessageAudienceSchema,
    recipients: z.array(sessionMessageRecipientSchema),
    total: z.number().int().nonnegative(),
  })
  .strict();
export type SessionMessageRecipientsResponse = z.infer<
  typeof sessionMessageRecipientsResponseSchema
>;
