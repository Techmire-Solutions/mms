import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ZodType, z } from "zod";
import type { Permission, User } from "@mms/contracts";
import {} from "@mms/contracts";
import { sendDatabaseError, sendForbidden, sendIfHttpDomainError } from "../errors/index.js";
import { parseRequest, replyValidationError } from "./zodRequest.js";
import { getRequestTenant } from "../index.js";
import { getOrSetMultiTier, invalidateMultiTierCache } from "../../cache/index.js";
import { userHasPermission } from "../../rbac/index.js";

export type RegisterModuleSetupConfigRoutesOptions<
  TConfigSchema extends ZodType = ZodType,
  TPrefsSchema extends ZodType = ZodType,
  TConfig = z.infer<TConfigSchema>,
  TPrefs = z.infer<TPrefsSchema>,
  TPrefsInput = never,
> = {
  domain?: string;
  canRead: (user: User) => boolean;
  setupWritePermission: Permission;
  /**
   * Optional per-body override for preference writes. Defaults to
   * `setupWritePermission`; used where a subset of a preference payload is more
   * sensitive than the module's general setup-write permission (e.g. the Users
   * role catalog requires the admin role, not just `settings.global.write`).
   */
  canWritePreferences?: (user: User, body: unknown) => boolean | Promise<boolean>;
  fieldConfigSchema: TConfigSchema;
  preferencesSchema: TPrefsSchema;
  loadFieldConfig: () => Promise<TConfig | null | unknown>;
  saveFieldConfig: (body: TConfig) => Promise<unknown>;
  loadPreferences: () => Promise<TPrefs | null | unknown>;
  /** Normalize prefs for GET fallback and before save. */
  normalizePreferences: (partial?: TPrefsInput, user?: User) => TPrefs;
  savePreferences: (normalized: TPrefs, rawBody?: unknown, user?: User) => Promise<unknown>;
  audit: (user: User, action: string, summary: string, entityId: string) => Promise<void>;
  /**
   * Optional preHandler for the two writes (field config + preferences). Workspace
   * settings are expensive to save and easy to hammer, so a module can attach its
   * own rate-limit bucket.
   */
  writePreHandler?: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  fieldConfigAuditAction: string;
  fieldConfigAuditSummary: string;
  preferencesAuditAction: string;
  preferencesAuditSummary: string;
  loadFieldConfigError?: string;
  saveFieldConfigError?: string;
  loadPreferencesError?: string;
  savePreferencesError?: string;
};

/**
 * Register GET/PUT `/field-config` + `/preferences` for module Setup with multi-tier L1/L2 caching.
 */
export function registerModuleSetupConfigRoutes<
  TConfigSchema extends ZodType = ZodType,
  TPrefsSchema extends ZodType = ZodType,
  TConfig = z.infer<TConfigSchema>,
  TPrefs = z.infer<TPrefsSchema>,
  TPrefsInput = never,
>(
  fastify: FastifyInstance,
  options: RegisterModuleSetupConfigRoutesOptions<
    TConfigSchema,
    TPrefsSchema,
    TConfig,
    TPrefs,
    TPrefsInput
  >,
): void {
  const canWriteSetup = (user: User) => userHasPermission(user, options.setupWritePermission);

  const domain = options.domain ?? options.fieldConfigAuditAction.split(".")[0] ?? "setup";

  const handleGetFieldConfig = async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.user as User;
    if (!options.canRead(user)) return sendForbidden(reply);
    const tenant = getRequestTenant() ?? user.workspaceSubdomain;
    try {
      if (tenant) {
        const config = await getOrSetMultiTier(
          tenant,
          `setup:${domain}`,
          "field-config",
          async () => options.loadFieldConfig(),
          { ttlSeconds: 600 },
        );
        return reply.send({ config });
      }
      const config = await options.loadFieldConfig();
      return reply.send({ config });
    } catch (error: unknown) {
      return sendDatabaseError(
        reply,
        options.loadFieldConfigError ?? "Failed to load field config",
        error,
      );
    }
  };
  fastify.get("/field-config", handleGetFieldConfig);
  fastify.get("/config/fields", handleGetFieldConfig);

  const handlePutFieldConfig = async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.user as User;
    if (!canWriteSetup(user)) return sendForbidden(reply);
    const body = parseRequest(options.fieldConfigSchema, request.body);
    if (!body.ok) return replyValidationError(reply, body.message);
    const tenant = getRequestTenant() ?? user.workspaceSubdomain;
    try {
      const saved = await options.saveFieldConfig(body.data as TConfig);
      if (tenant) {
        await invalidateMultiTierCache({
          tenantId: tenant,
          domain: `setup:${domain}`,
          key: "field-config",
        });
      }
      try {
        await options.audit(
          user,
          options.fieldConfigAuditAction,
          options.fieldConfigAuditSummary,
          "field-config",
        );
      } catch (auditError) {
        fastify.log.warn({ err: auditError }, "Failed to record field config audit log");
      }
      return reply.send({ success: true, config: saved });
    } catch (error: unknown) {
      return (
        sendIfHttpDomainError(reply, error) ??
        sendDatabaseError(
          reply,
          options.saveFieldConfigError ?? "Failed to save field config",
          error,
        )
      );
    }
  };
  const writeRouteOptions = options.writePreHandler ? { preHandler: options.writePreHandler } : {};
  fastify.put("/field-config", writeRouteOptions, handlePutFieldConfig);
  fastify.put("/config/fields", writeRouteOptions, handlePutFieldConfig);

  const handleGetPreferences = async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.user as User;
    if (!options.canRead(user)) return sendForbidden(reply);
    const tenant = getRequestTenant() ?? user.workspaceSubdomain;
    try {
      if (tenant) {
        const preferences = await getOrSetMultiTier(
          tenant,
          `setup:${domain}`,
          "preferences",
          async () => {
            const loaded = await options.loadPreferences();
            return loaded ?? options.normalizePreferences();
          },
          { ttlSeconds: 600 },
        );
        return reply.send({
          preferences: preferences ?? options.normalizePreferences(),
        });
      }
      const preferences = await options.loadPreferences();
      return reply.send({
        preferences: preferences ?? options.normalizePreferences(),
      });
    } catch (error: unknown) {
      return sendDatabaseError(
        reply,
        options.loadPreferencesError ?? "Failed to load preferences",
        error,
      );
    }
  };
  fastify.get("/preferences", handleGetPreferences);
  fastify.get("/config/preferences", handleGetPreferences);

  const handlePutPreferences = async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.user as User;
    const writeAllowed = options.canWritePreferences
      ? await options.canWritePreferences(user, request.body)
      : canWriteSetup(user);
    if (!writeAllowed) return sendForbidden(reply);
    const body = parseRequest(options.preferencesSchema, request.body);
    if (!body.ok) return replyValidationError(reply, body.message);
    const tenant = getRequestTenant() ?? user.workspaceSubdomain;
    try {
      const saved = await options.savePreferences(
        options.normalizePreferences(body.data as TPrefsInput, user),
        body.data,
        user,
      );
      if (tenant) {
        await invalidateMultiTierCache({
          tenantId: tenant,
          domain: `setup:${domain}`,
          key: "preferences",
        });
      }
      try {
        await options.audit(
          user,
          options.preferencesAuditAction,
          options.preferencesAuditSummary,
          "preferences",
        );
      } catch (auditError) {
        fastify.log.warn({ err: auditError }, "Failed to record preferences audit log");
      }
      return reply.send({ success: true, preferences: saved });
    } catch (error: unknown) {
      return (
        sendIfHttpDomainError(reply, error) ??
        sendDatabaseError(
          reply,
          options.savePreferencesError ?? "Failed to save preferences",
          error,
        )
      );
    }
  };
  fastify.put("/preferences", writeRouteOptions, handlePutPreferences);
  fastify.put("/config/preferences", writeRouteOptions, handlePutPreferences);
}
