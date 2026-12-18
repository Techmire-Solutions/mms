import type { FastifyPluginAsync } from "fastify";
import {
  OBLIGATIONS_MODULE_MANIFEST,
  obligationCommissionsContract,
  type User,
} from "@mms/contracts";
import { initServer, type RouterImplementation } from "@ts-rest/fastify";
import {
  installContractErrorHandler,
  standardRequestValidationErrorHandler,
} from "@mms/be-core/http/routes";
import type { ContractRouteArgs, ContractRouteResponse } from "@mms/be-core/http/routes";
import { canReadCollection, userHasPermission } from "@mms/be-core/rbac";
import { mapDomainError } from "@mms/be-core/http/errors";
import { obligationsUseCases } from "../../use-cases/index.js";

const s = initServer();
type Contract = typeof obligationCommissionsContract;

const FORBIDDEN = {
  status: 403 as const,
  body: { type: "forbidden", message: "Insufficient permissions" },
};

function commissionError(error: unknown, fallbackMessage: string) {
  const mapped = mapDomainError(error);
  if (mapped) return { status: mapped.status, body: mapped.body };
  return { status: 500, body: { type: "database_error", message: fallbackMessage } };
}

/** Setup rates change how future receipts split money: they need the module's setup-write right. */
function canEditCommissions(user: User): boolean {
  return userHasPermission(user, OBLIGATIONS_MODULE_MANIFEST.permissions.setupWrite);
}

/**
 * Contact-wise commission rates. Reading is open to anyone who can read receipts (the entry form
 * needs the rates to decide whether to ask "Apply commission?"); writing is a Setup action.
 */
export const obligationCommissionRouter: FastifyPluginAsync = async (fastify) => {
  installContractErrorHandler(fastify);

  const router = s.router(obligationCommissionsContract, {
    listCommissions: async ({
      request,
    }: ContractRouteArgs<Contract["listCommissions"]>): Promise<
      ContractRouteResponse<Contract["listCommissions"]>
    > => {
      const user = request.user as User;
      if (!canReadCollection(user, OBLIGATIONS_MODULE_MANIFEST.collectionKey)) return FORBIDDEN;
      try {
        const commissions = await obligationsUseCases.runObligationsRead(() =>
          obligationsUseCases.loadContactCommissions(),
        );
        return { status: 200 as const, body: { commissions } };
      } catch (error: unknown) {
        request.log.warn({ err: error }, "obligations: listCommissions failed");
        return commissionError(error, "Failed to list commission rates");
      }
    },
    saveCommissions: async ({
      body,
      request,
    }: ContractRouteArgs<Contract["saveCommissions"]>): Promise<
      ContractRouteResponse<Contract["saveCommissions"]>
    > => {
      if (!canEditCommissions(request.user as User)) return FORBIDDEN;
      try {
        const commissions = await obligationsUseCases.saveContactCommissions(body);
        return { status: 200 as const, body: { commissions } };
      } catch (error: unknown) {
        request.log.warn({ err: error }, "obligations: saveCommissions failed");
        return commissionError(error, "Failed to save commission rates");
      }
    },
    deleteCommission: async ({
      params,
      request,
    }: ContractRouteArgs<Contract["deleteCommission"]>): Promise<
      ContractRouteResponse<Contract["deleteCommission"]>
    > => {
      if (!canEditCommissions(request.user as User)) return FORBIDDEN;
      try {
        await obligationsUseCases.deleteContactCommission(params.id);
        return { status: 200 as const, body: { success: true as const } };
      } catch (error: unknown) {
        request.log.warn({ err: error }, "obligations: deleteCommission failed");
        return commissionError(error, "Failed to remove commission rate");
      }
    },
  } as unknown as RouterImplementation<Contract>);

  await fastify.register(s.plugin(router), {
    requestValidationErrorHandler: standardRequestValidationErrorHandler,
    responseValidation: true,
  });
};
