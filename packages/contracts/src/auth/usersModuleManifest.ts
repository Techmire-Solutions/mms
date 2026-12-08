import { z } from "zod";
import type { Permission } from "./permissions.js";

/** Allowed workspace user status states. */
export const userStatusSchema = z.enum(["active", "inactive", "suspended"]);

const userFormContactIdSchema = z.union([
  z.string().trim().min(1, "users.addErrorContact"),
  z.number(),
]);

/**
 * Setup-defined custom field values for a workspace user.
 *
 * Keys are `user_field_configs` custom-field ids and values are the scalar the
 * field stores. This is the only way custom values reach the backend: the server
 * re-validates every key against the tenant field registry before writing it into
 * `tenant_users.profile_json`, so an unknown key is a 400 rather than a silent
 * drop, and a reserved auth column can never be addressed through this map.
 */
export const userCustomFieldValuesSchema = z
  .record(
    z.string().trim().min(1).max(64),
    z.union([z.string().max(2000), z.number().finite(), z.boolean(), z.null()]),
  )
  .optional();

/** Setup custom field values keyed by custom-field id. */
export type UserCustomFieldValues = z.infer<typeof userCustomFieldValuesSchema>;

/**
 * Shared form contract for editing a workspace user.
 *
 * Passthrough mirrors the create contract: the edit form validates Setup
 * custom-field values with the same Zod schema it submits (react-hook-form drops
 * keys a resolver does not return), while the update helper reads only its
 * explicit allowlist plus the validated `customFields` map.
 */
export const editWorkspaceUserSchema = z
  .object({
    contactId: userFormContactIdSchema,
    role: z.string().min(1, "users.errorRoleRequired"),
    status: userStatusSchema,
    twoFactorEnabled: z.boolean(),
    expectedUpdatedAt: z.string().optional(),
    customFields: userCustomFieldValuesSchema,
    /** Grant the (changed) role until `roleExpiry`. The server records the prior role. */
    temporaryRole: z.boolean().optional(),
    roleExpiry: z.string().optional(),
  })
  .passthrough();

/** Values accepted by the workspace user edit form. */
export type EditWorkspaceUserInput = z.infer<typeof editWorkspaceUserSchema>;

/** Admin-issued temporary password for an existing workspace user. */
export const resetWorkspaceUserPasswordSchema = z
  .object({
    temporaryPassword: z.string().min(1, "users.resetPasswordRequired"),
  })
  .strict();

/** Values accepted by the admin-issued temporary password reset action. */
export type ResetWorkspaceUserPasswordInput = z.infer<typeof resetWorkspaceUserPasswordSchema>;

/** Shared form contract for inviting a workspace user. */
export const inviteWorkspaceUserSchema = z
  .object({
    contactId: userFormContactIdSchema,
    role: z.string().min(1, "users.errorRoleRequired"),
    status: userStatusSchema,
    sendEmail: z.boolean(),
    customFields: userCustomFieldValuesSchema,
  })
  .strict();

/** Values accepted by the workspace user invite form. */
export type InviteWorkspaceUserInput = z.infer<typeof inviteWorkspaceUserSchema>;

/** How long a tenant "set your password" OTP code stays valid. */
export const TENANT_PASSWORD_OTP_TTL_MINUTES = 10;

/** Max failed OTP verifies per tenant password-reset/activation artifact before it is invalidated. */
export const TENANT_OTP_MAX_ATTEMPTS = 5;

/** Step 1 — request a one-time code (used for both forgot-password and first-time activation). */
export const requestTenantPasswordResetSchema = z
  .object({
    email: z.string().trim().min(1, "auth.emailRequired"),
  })
  .strict();

export type RequestTenantPasswordResetInput = z.infer<typeof requestTenantPasswordResetSchema>;

/** Step 2 — verify the emailed code before showing the new-password fields. */
export const verifyTenantPasswordResetSchema = z
  .object({
    email: z.string().trim().min(1, "auth.emailRequired"),
    code: z.string().min(1, "auth.otpIncomplete"),
  })
  .strict();

export type VerifyTenantPasswordResetInput = z.infer<typeof verifyTenantPasswordResetSchema>;

/** Step 3 — re-submit the code with the chosen password to actually set it. */
export const resetTenantPasswordSchema = z
  .object({
    email: z.string().trim().min(1, "auth.emailRequired"),
    code: z.string().min(1, "auth.otpIncomplete"),
    password: z.string().min(1, "users.resetPasswordRequired"),
  })
  .strict();

export type ResetTenantPasswordInput = z.infer<typeof resetTenantPasswordSchema>;

/**
 * Shared form contract for creating a workspace user.
 *
 * `customFields` is the supported channel for Setup-defined field values (see
 * `userCustomFieldValuesSchema`); passthrough stays for the legacy flat shape that
 * older client bundles and CSV imports still send, and every extra key is ignored
 * by the create helper unless it is part of the validated custom-field map.
 */
export const createWorkspaceUserSchema = z
  .object({
    contactId: userFormContactIdSchema,
    email: z.string().optional(),
    username: z.string().optional(),
    name: z.string().optional(),
    phone: z.string().optional(),
    role: z.string().min(1, "users.errorRoleRequired"),
    status: userStatusSchema,
    temporaryRole: z.boolean().optional(),
    roleExpiry: z.string().optional(),
    setupMethod: z.enum(["invite", "password"]),
    password: z.string().optional(),
    temporaryPassword: z.string().optional(),
    forceReset: z.boolean().optional(),
    twoFactorEnabled: z.boolean(),
    customFields: userCustomFieldValuesSchema,
  })
  .passthrough()
  .superRefine((value, ctx) => {
    // A password-method account without a password would be created with an empty
    // credential hash (unloggable), so the contract rejects it outright.
    const effectivePassword = value.password ?? value.temporaryPassword;
    if (value.setupMethod === "password" && !effectivePassword?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message: "users.addErrorPassword",
      });
    }
  });

/** Values accepted by the workspace user create form. */
export type CreateWorkspaceUserInput = z.infer<typeof createWorkspaceUserSchema>;

/** Validates persisted and transfer-level workspace user records. */
export const workspaceUserRecordSchema = z
  .object({
    id: z.string(),
    contactId: z.union([z.string(), z.number()]).optional(),
    name: z.string(),
    email: z.string(),
    loginEmail: z.string().optional(),
    mustChangePassword: z.boolean().optional(),
    temporaryPassword: z.string().optional(),
    phone: z.string().optional().default(""),
    role: z.string(),
    status: userStatusSchema.optional().default("active"),
    twoFactorEnabled: z.boolean().optional().default(false),
    lastLogin: z.string().optional().default(""),
    createdDate: z.string().optional().default(""),
    failedLoginAttempts: z.number().optional().default(0),
    activeSessions: z.number().optional().default(0),
    avatarInitials: z.string().optional().default(""),
    deletedAt: z.string().nullable().optional(),
    deletedBy: z.string().nullable().optional(),
    emailVerifiedAt: z.string().nullable().optional(),
    /** Row version for optimistic concurrency (`expectedUpdatedAt` on update). */
    updatedAt: z.string().optional(),
  })
  .passthrough();

/** Validates arrays of workspace user records. */
export const workspaceUserListSchema = z.array(workspaceUserRecordSchema);

/**
 * Fields a client may set on workspace users via the bulk upsert endpoint
 * (`PUT /api/users/bulk`). Strip-mode on purpose (no `.passthrough()`): every
 * credential, lifecycle, tenant, and derived-auth field (`temporaryPassword`,
 * `passwordHash`, `deletedAt`, `deletedBy`, `emailVerifiedAt`,
 * `pendingLoginEmail`, `mustChangePassword`, `workspaceSubdomain`,
 * `loginEmail`, `profileJson`) is dropped rather than forwarded to
 * `saveUsers`. `status`/`twoFactorEnabled` deliberately carry no defaults so an
 * omitted key means "leave unchanged" instead of silently reactivating an
 * account or downgrading 2FA.
 */
export const workspaceUserBulkUpdateRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  phone: z.string().optional(),
  contactId: z.union([z.string(), z.number()]).optional(),
  role: z.string(),
  status: userStatusSchema.optional(),
  twoFactorEnabled: z.boolean().optional(),
});

/** Validates arrays of workspace user bulk-update rows. */
export const bulkUpdateWorkspaceUsersSchema = z.array(workspaceUserBulkUpdateRowSchema);

/** Allowed user activity log action codes. */
export const activityActionSchema = z.enum([
  "login",
  "login_failed",
  "create",
  "update",
  "delete",
  "role_change",
]);

/** Validates single user activity log entries. */
export const activityLogRecordSchema = z.object({
  id: z.string(),
  userId: z.string(),
  userName: z.string().optional(),
  action: activityActionSchema,
  module: z.string(),
  detail: z.string(),
  ts: z.string(),
  ip: z.string(),
});

/** Validates arrays of user activity log entries. */
export const activityLogListSchema = z.array(activityLogRecordSchema);

/** Users module manifest — aligns with globle1 universal module architecture. */
export const USERS_MODULE_MANIFEST = {
  moduleId: "users",
  entityType: "User",
  collectionKey: "users",
  /** Legacy remap / backup key — typed field-config lives on `user_field_configs`. */
  settingsObjectKey: "users_settings",
  configObjectKey: "user_field_config",
  preferencesObjectKey: "user_module_preferences",
  columnPreferencesObjectKey: "users_user_column_preferences",
  restBasePath: "/api/users",
  analyticsCategory: "users",
  tiers: ["work", "reports", "setup"] as const,
  setupSubTabs: ["permissions", "preferences"] as const,
  /** Soft-delete via tenant_users.deleted_at; status remains invite/suspend lifecycle. */
  softDelete: {
    workExcludesDeleted: true,
    reportsIncludeDeleted: false,
    exportsIncludeDeleted: false,
    captureDeletionReason: false,
    retentionDays: null,
  },
  permissions: {
    read: "users.read",
    write: "users.manage",
    delete: "users.manage",
    setupView: "configuration.view",
    setupWrite: "settings.global.write",
    export: "users.manage",
    reports: "users.read",
  } satisfies Record<string, Permission>,
  work: {
    directoryViews: ["table", "cards"] as const,
    bulkActions: ["whatsapp", "sms", "email", "delete"] as const,
  },
  defaultPageSize: 50,
  maxPageSize: 100,
  defaultExportFilename: "users.csv",
  exportChunkSize: 100,
} as const;

/** Union of supported top-level tiers in the Users module. */
export type UsersModuleTier = (typeof USERS_MODULE_MANIFEST.tiers)[number];
