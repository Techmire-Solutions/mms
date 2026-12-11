import {
  sessionMessageRecipientsResponseSchema,
  type SessionMessageAudience,
  type SessionMessageRecipient,
} from "@mms/contracts";
import { apiContract } from "@mms/fe-core/api/tsRest";
import { assertContractOk } from "@mms/fe-core/api/contractError";

/**
 * Lean recipients (contact + primary phone/email) for one session audience.
 *
 * On-demand rather than a cached list query: a session can hold thousands of enrollments and the
 * result is only needed when the operator actually opens the composer. The endpoint requires
 * `messaging.write`, so the caller must gate the action on that permission.
 */
export async function fetchSessionMessageRecipients(
  sessionId: string,
  audience: SessionMessageAudience,
): Promise<SessionMessageRecipient[]> {
  const response = await apiContract.sessions.messageRecipients({
    params: { id: sessionId },
    query: { audience },
  });
  assertContractOk(response, "Failed to load message recipients");
  return sessionMessageRecipientsResponseSchema.parse(response.body).recipients;
}
