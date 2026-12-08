import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import {
  USERS_MODULE_MANIFEST,
  userFieldConfigPutBodySchema,
  userPreferencesPutBodySchema,
  normalizeUserModulePreferences,
  composeUsersSettings,
  type User,
} from "@mms/contracts";
import { registerModuleSetupConfigRoutes } from "../lib/registerModuleSetupConfigRoutes.js";
import { ARTIFACT_RATE_LIMIT } from "../lib/rateLimitConfig.js";
import { createStrictRateLimitGuard } from "../deps.js";
import { canReadCollection, userHasPermission } from "@mms/be-core/rbac";
import { sendDatabaseError, sendForbidden } from "@mms/be-core/http/errors";
import { loadUserFieldConfig, saveUserFieldConfig } from "../services/userConfigService.js";
import {
  loadUserModulePreferences,
  saveUserModulePreferences,
} from "../services/userPreferencesService.js";
import { auditUser } from "./userRouteHelpers.js";
import { canWriteUserPreferences } from "./userSetupConfigAuthorization.js";

/** Users Setup field-config + preferences (typed FORCE-RLS tables). */
export const userSetupConfigRoutes: FastifyPluginAsync = async (fastify) => {
  // Setup writes change workspace-wide policy (roles, verification) — throttle them.
  const artifactRateLimit = createStrictRateLimitGuard(fastify, ARTIFACT_RATE_LIMIT);
  const writePreHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    await artifactRateLimit(request, reply);
  };

  registerModuleSetupConfigRoutes(fastify, {
    writePreHandler,
    canRead: (user) =>
      canReadCollection(user, "users") ||
      userHasPermission(user, USERS_MODULE_MANIFEST.permissions.setupView),
    setupWritePermission: USERS_MODULE_MANIFEST.permissions.setupWrite,
    canWritePreferences: canWriteUserPreferences,
    fieldConfigSchema: userFieldConfigPutBodySchema,
    preferencesSchema: userPreferencesPutBodySchema,
    loadFieldConfig: loadUserFieldConfig,
    saveFieldConfig: (body) => saveUserFieldConfig(body),
    loadPreferences: loadUserModulePreferences,
    normalizePreferences: (partial, user) => normalizeUserModulePreferences(partial, user?.role),
    savePreferences: (normalized, rawBody, user) =>
      saveUserModulePreferences(normalized, {
        actorRole: user?.role,
        expectedUpdatedAt:
          typeof (rawBody as { expectedUpdatedAt?: unknown } | undefined)?.expectedUpdatedAt ===
          "string"
            ? (rawBody as { expectedUpdatedAt: string }).expectedUpdatedAt
            : undefined,
      }),
    audit: auditUser,
    fieldConfigAuditAction: "user.field-config",
    fieldConfigAuditSummary: "Updated user field configuration",
    preferencesAuditAction: "user.preferences",
    preferencesAuditSummary: "Updated user module preferences",
    loadFieldConfigError: "Failed to load user field config",
    saveFieldConfigError: "Failed to save user field config",
    loadPreferencesError: "Failed to load user preferences",
    savePreferencesError: "Failed to save user preferences",
  });

  const handleGetComposed = async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.user as User;
    if (
      !canReadCollection(user, "users") &&
      !userHasPermission(user, USERS_MODULE_MANIFEST.permissions.setupView)
    ) {
      return sendForbidden(reply);
    }
    try {
      const [fieldConfig, preferences] = await Promise.all([
        loadUserFieldConfig(),
        loadUserModulePreferences(),
      ]);
      const composed = composeUsersSettings(fieldConfig, preferences);
      return reply.send(composed);
    } catch (error: unknown) {
      return sendDatabaseError(reply, "Failed to load composed user configuration", error);
    }
  };

  fastify.get("/config/composed", handleGetComposed);
  fastify.get("/composed", handleGetComposed);
};
