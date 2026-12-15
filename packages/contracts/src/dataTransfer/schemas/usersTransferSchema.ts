/**
 * @file usersTransferSchema.ts
 * @description Standardized, DRY and symmetric SSOT data transfer schema for Users.
 */

import { z } from "zod";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../index.js";

const userText = (max: number) => z.string().trim().max(max);

export interface UserTransferEntity {
  name: string;
  email: string;
  role: string;
  status?: string;
  phone?: string;
  twoFactorEnabled?: boolean;
  notes?: string;
  loginEmail?: string;
  roleSource?: string;
  mustChangePassword?: boolean;
  lastLogin?: string;
  failedLoginAttempts?: number;
  emailVerifiedAt?: string | null;
}

export const usersTransferSchema: ModuleTransferSchema<UserTransferEntity> =
  createModuleTransferSchema<UserTransferEntity>({
    moduleId: "users",
    entityNounPlural: "users",
    defaultFilename: "users.csv",
    duplicateKey: (row) => row.email?.trim().toLowerCase() || null,
    fields: [
      {
        key: "name",
        label: "Full Name",
        aliases: ["Name", "user_name"],
        required: true,
        sample: "Fatima Zahra",
        extract: (u) => u.name || "",
        validate: userText(200),
      },
      {
        key: "email",
        label: "Email Address",
        aliases: ["Email", "login_email", "username"],
        required: true,
        sample: "fatima@madrasa.org",
        extract: (u) => u.email || "",
        parse: (raw) => raw.trim().toLowerCase(),
        validate: userText(255),
      },
      {
        key: "role",
        label: "Role",
        aliases: ["user_role", "Access Role"],
        required: true,
        sample: "teacher",
        extract: (u) => u.role || "viewer",
        validate: userText(100),
      },
      {
        key: "status",
        label: "Status",
        aliases: ["Account Status"],
        sample: "active",
        extract: (u) => u.status || "active",
        validate: userText(50),
      },
      {
        key: "phone",
        label: "Phone Number",
        aliases: ["Phone", "mobile"],
        sample: "+923001234567",
        extract: (u) => u.phone || "",
        parse: (raw) => raw.trim().replace(/^'+/, ""),
        validate: userText(50),
      },
      {
        key: "twoFactorEnabled",
        label: "2FA Enabled",
        aliases: ["2fa", "two_factor"],
        sample: "No",
        extract: (u) => (u.twoFactorEnabled ? "Yes" : "No"),
        parse: (raw) => {
          const v = raw.trim().toLowerCase();
          return v === "yes" || v === "true" || v === "1";
        },
        validate: z.union([z.boolean(), z.string()]),
      },
      {
        key: "notes",
        label: "Notes",
        aliases: ["Remarks"],
        sample: "Primary school branch admin",
        extract: (u) => u.notes || "",
        validate: userText(2000),
      },
      {
        key: "loginEmail",
        label: "Login Email",
        transfer: "export-only",
        extract: (u) => u.loginEmail || "",
      },
      {
        key: "roleSource",
        label: "Role Source",
        transfer: "export-only",
        extract: (u) => u.roleSource || "manual",
      },
      {
        key: "mustChangePassword",
        label: "Must Change Password",
        transfer: "export-only",
        extract: (u) => (u.mustChangePassword ? "Yes" : "No"),
      },
      {
        key: "lastLogin",
        label: "Last Login",
        transfer: "export-only",
        extract: (u) => u.lastLogin || "",
      },
      {
        key: "failedLoginAttempts",
        label: "Failed Login Attempts",
        transfer: "export-only",
        extract: (u) => (u.failedLoginAttempts != null ? String(u.failedLoginAttempts) : "0"),
      },
      {
        key: "emailVerifiedAt",
        label: "Email Verified At",
        transfer: "export-only",
        extract: (u) => u.emailVerifiedAt || "",
      },
    ],
  });

registerModuleTransferSchema(usersTransferSchema);
