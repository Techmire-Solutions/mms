import { sessionIdParamsSchema, sessionReadErrors } from "./sessionContractShared.js";
import {
  sessionMessageRecipientsQuerySchema,
  sessionMessageRecipientsResponseSchema,
} from "../sessions/sessionMessageRecipients.js";

/**
 * Session audience messaging recipients. A separate module keeps `sessions.contract.ts` inside the
 * file-size ceiling (same split as `sessions.contract.bulk.ts`).
 */
export const sessionMessageContractEndpoints = {
  messageRecipients: {
    method: "GET" as const,
    path: "/api/sessions/:id/message-recipients",
    pathParams: sessionIdParamsSchema,
    query: sessionMessageRecipientsQuerySchema,
    responses: {
      200: sessionMessageRecipientsResponseSchema,
      ...sessionReadErrors,
    },
    summary: "Lean messaging recipients for a session audience (faculty/students/teachers)",
  },
};
