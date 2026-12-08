import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { User } from "@mms/contracts";
import { isQueryFlagTrue, userCoreContract } from "@mms/contracts";
import { initServer, type RouterImplementation } from "@ts-rest/fastify";
import { standardRequestValidationErrorHandler } from "@mms/be-core/http/routes";
import type { ContractRouteArgs, ContractRouteResponse } from "@mms/be-core/http/routes";
import { canReadCollection, canWriteCollection, canDeleteCollection } from "@mms/be-core/rbac";
import { usersUseCases } from "../use-cases/usersUseCases.js";
import {
  ADMIN_CREDENTIAL_RATE_LIMIT,
  DESTRUCTIVE_RATE_LIMIT,
  WRITE_RATE_LIMIT,
} from "../lib/rateLimitConfig.js";
import { createStrictRateLimitGuard } from "../deps.js";
import { resolveRequestOrigin } from "@mms/be-core/http";
import {
  buildUserResetPasswordRoute,
  handleUserBulkDelete,
  handleUserBulkRestore,
  handleUserBulkUpdate,
  handleUserRouterError,
} from "./userContractHandlers.js";

const s = initServer();

export const userContractRouter: FastifyPluginAsync = async (fastify) => {
  // Three buckets, by cost and blast radius:
  // - write:      ordinary administration (create/invite/bulk edit)
  // - destructive: archive/restore/verify — a burst here is far more damaging
  // - credential: admin-issued temporary passwords (hashing + session revocation)
  const writeRateLimit = createStrictRateLimitGuard(fastify, WRITE_RATE_LIMIT);
  const destructiveRateLimit = createStrictRateLimitGuard(fastify, DESTRUCTIVE_RATE_LIMIT);
  const credentialRateLimit = createStrictRateLimitGuard(fastify, ADMIN_CREDENTIAL_RATE_LIMIT);
  const rateLimitPreHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    await writeRateLimit(request, reply);
  };
  const destructivePreHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    await destructiveRateLimit(request, reply);
  };
  const handlers = {
    list: async ({
      query,
      request,
    }: ContractRouteArgs<(typeof userCoreContract)["list"]>): Promise<
      ContractRouteResponse<(typeof userCoreContract)["list"]>
    > => {
      const user = request.user as User;
      if (!canReadCollection(user, "users")) {
        return {
          status: 403 as const,
          body: { type: "forbidden", message: "Insufficient permissions" },
        };
      }
      const includeDeleted = isQueryFlagTrue(query?.includeDeleted);
      if (includeDeleted && !canDeleteCollection(user, "users")) {
        return {
          status: 403 as const,
          body: { type: "forbidden", message: "Insufficient permissions" },
        };
      }
      try {
        const result = await usersUseCases.loadUsersPage({
          ...query,
          includeDeleted,
        });
        return { status: 200 as const, body: result };
      } catch (err) {
        return handleUserRouterError(err, request, "Failed to list users");
      }
    },
    create: {
      hooks: { preHandler: rateLimitPreHandler },
      handler: async ({
        body,
        request,
      }: ContractRouteArgs<(typeof userCoreContract)["create"]>): Promise<
        ContractRouteResponse<(typeof userCoreContract)["create"]>
      > => {
        const user = request.user as User;
        if (!canWriteCollection(user, "users")) {
          return {
            status: 403 as const,
            body: { type: "forbidden", message: "Insufficient permissions" },
          };
        }
        try {
          const {
            user: created,
            inviteEmailSent,
            inviteEmailError,
          } = await usersUseCases.createWorkspaceUser(
            body,
            String(user.id),
            user.role,
            request.ip,
            resolveRequestOrigin(request),
          );
          return {
            status: 200 as const,
            body: { user: created, inviteEmailSent, inviteEmailError },
          };
        } catch (err: unknown) {
          return handleUserRouterError(err, request, "Failed to create workspace user");
        }
      },
    },
    update: {
      hooks: { preHandler: rateLimitPreHandler },
      handler: async ({
        params: { id },
        body,
        request,
      }: ContractRouteArgs<(typeof userCoreContract)["update"]>): Promise<
        ContractRouteResponse<(typeof userCoreContract)["update"]>
      > => {
        const user = request.user as User;
        if (!canWriteCollection(user, "users")) {
          return {
            status: 403 as const,
            body: { type: "forbidden", message: "Insufficient permissions" },
          };
        }
        try {
          const updated = await usersUseCases.updateWorkspaceUser(
            id,
            body,
            String(user.id),
            user.role,
            request.ip,
          );
          return { status: 200 as const, body: { user: updated } };
        } catch (err: unknown) {
          return handleUserRouterError(err, request, "Failed to update workspace user");
        }
      },
    },
    invite: {
      hooks: { preHandler: rateLimitPreHandler },
      handler: async ({
        body,
        request,
      }: ContractRouteArgs<(typeof userCoreContract)["invite"]>): Promise<
        ContractRouteResponse<(typeof userCoreContract)["invite"]>
      > => {
        const user = request.user as User;
        if (!canWriteCollection(user, "users")) {
          return {
            status: 403 as const,
            body: { type: "forbidden", message: "Insufficient permissions" },
          };
        }
        try {
          const {
            user: invited,
            inviteEmailSent,
            inviteEmailError,
          } = await usersUseCases.inviteWorkspaceUser(
            body,
            String(user.id),
            user.role,
            request.ip,
            resolveRequestOrigin(request),
          );
          return {
            status: 200 as const,
            body: { user: invited, inviteEmailSent, inviteEmailError },
          };
        } catch (err: unknown) {
          return handleUserRouterError(err, request, "Failed to invite workspace user");
        }
      },
    },
    bulkUpdate: {
      hooks: { preHandler: rateLimitPreHandler },
      handler: handleUserBulkUpdate,
    },
    bulkDelete: { hooks: { preHandler: destructivePreHandler }, handler: handleUserBulkDelete },
    bulkRestore: { hooks: { preHandler: destructivePreHandler }, handler: handleUserBulkRestore },
    delete: {
      hooks: { preHandler: destructivePreHandler },
      handler: async ({
        params: { id },
        request,
      }: ContractRouteArgs<(typeof userCoreContract)["delete"]>): Promise<
        ContractRouteResponse<(typeof userCoreContract)["delete"]>
      > => {
        const user = request.user as User;
        if (!canDeleteCollection(user, "users")) {
          return {
            status: 403 as const,
            body: { type: "forbidden", message: "Insufficient permissions" },
          };
        }
        try {
          const ok = await usersUseCases.deleteUserById(id, String(user.id), user.role, request.ip);
          if (!ok)
            return { status: 404 as const, body: { type: "not_found", message: "User not found" } };
          return { status: 200 as const, body: { success: true } };
        } catch (error: unknown) {
          return handleUserRouterError(error, request, "Failed to delete user");
        }
      },
    },
    restore: {
      hooks: { preHandler: destructivePreHandler },
      handler: async ({
        params: { id },
        request,
      }: ContractRouteArgs<(typeof userCoreContract)["restore"]>): Promise<
        ContractRouteResponse<(typeof userCoreContract)["restore"]>
      > => {
        const user = request.user as User;
        if (!canDeleteCollection(user, "users")) {
          return {
            status: 403 as const,
            body: { type: "forbidden", message: "Insufficient permissions" },
          };
        }
        try {
          const ok = await usersUseCases.restoreUserById(
            id,
            user.role,
            String(user.id),
            request.ip,
          );
          if (!ok)
            return { status: 404 as const, body: { type: "not_found", message: "User not found" } };
          return { status: 200 as const, body: { success: true } };
        } catch (err: unknown) {
          return handleUserRouterError(err, request, "Failed to restore user");
        }
      },
    },
    verifyEmail: {
      hooks: { preHandler: rateLimitPreHandler },
      handler: async ({
        params: { id },
        request,
      }: ContractRouteArgs<(typeof userCoreContract)["verifyEmail"]>): Promise<
        ContractRouteResponse<(typeof userCoreContract)["verifyEmail"]>
      > => {
        const user = request.user as User;
        if (!canWriteCollection(user, "users")) {
          return {
            status: 403 as const,
            body: { type: "forbidden", message: "Insufficient permissions" },
          };
        }
        try {
          const ok = await usersUseCases.verifyUserEmailById(
            id,
            user.role,
            String(user.id),
            request.ip,
          );
          if (!ok)
            return { status: 404 as const, body: { type: "not_found", message: "User not found" } };
          return { status: 200 as const, body: { success: true } };
        } catch (err: unknown) {
          return handleUserRouterError(err, request, "Failed to verify user email");
        }
      },
    },
    resetPassword: buildUserResetPasswordRoute(credentialRateLimit),
  } satisfies Record<keyof typeof userCoreContract, unknown>;
  const router = s.router(
    userCoreContract,
    handlers as unknown as RouterImplementation<typeof userCoreContract>,
  );

  await fastify.register(s.plugin(router), {
    requestValidationErrorHandler: standardRequestValidationErrorHandler,
  });
};
