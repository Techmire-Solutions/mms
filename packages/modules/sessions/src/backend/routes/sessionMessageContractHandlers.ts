import {
  MESSAGING_MODULE_MANIFEST,
  SESSIONS_MODULE_MANIFEST,
  type sessionContract,
  type User,
} from "@mms/contracts";
import { canReadCollection, userHasPermission } from "@mms/be-core/rbac";
import { handleContractError } from "@mms/be-core/http/routes";
import type { ContractRouteArgs, ContractRouteResponse } from "@mms/be-core/http/routes";
import { withTenant } from "@mms/db/context";
import { sessionsUseCases } from "../use-cases/index.js";

const COLLECTION = SESSIONS_MODULE_MANIFEST.collectionKey;

/**
 * Session-audience messaging recipients (`GET /api/sessions/:id/message-recipients`).
 *
 * Reading a session is not enough: the response is contact PII that only exists to feed the
 * message composer, so it also requires `messaging.write` — a user who cannot send messages must
 * not be able to enumerate the session roster's phone numbers/emails through this endpoint.
 */
export const sessionMessageContractHandlers = {
  messageRecipients: async ({
    params: { id },
    query,
    request,
  }: ContractRouteArgs<(typeof sessionContract)["messageRecipients"]>): Promise<
    ContractRouteResponse<(typeof sessionContract)["messageRecipients"]>
  > => {
    const user = request.user as User;
    if (!canReadCollection(user, COLLECTION))
      return {
        status: 403 as const,
        body: { type: "forbidden", message: "Insufficient permissions" },
      };
    if (!userHasPermission(user, MESSAGING_MODULE_MANIFEST.permissions.write))
      return {
        status: 403 as const,
        body: { type: "forbidden", message: "Insufficient permissions" },
      };
    try {
      const recipients = await withTenant(
        String(request.tenant?.id),
        () => sessionsUseCases.listMessageRecipients(id, query.audience),
        { readOnly: true },
      );
      return {
        status: 200 as const,
        body: { audience: query.audience, recipients, total: recipients.length },
      };
    } catch (error) {
      return handleContractError(request, error, {
        status: 500,
        body: { type: "database_error", message: "Failed to load message recipients" },
      });
    }
  },
};
