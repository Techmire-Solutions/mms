/**
 * @file platformContactsTransferSchema.ts
 * @description Transfer schema for the platform console contact directory.
 *
 * The platform console is not a tenant grid module, so this schema is deliberately
 * not registered in the tenant module registry. It still owns the CSV headers and
 * sample row for the platform contact template, parser, and export so they cannot
 * drift apart.
 */

import { z } from "zod";
import type { PlatformContactDto } from "../schemas/platformContacts.dto.js";
import { platformContactKindSchema } from "../schemas/platformContacts.dto.js";
import { createModuleTransferSchema, type ModuleTransferSchema } from "../dataTransfer/index.js";

export const platformContactsTransferSchema: ModuleTransferSchema<PlatformContactDto> =
  createModuleTransferSchema<PlatformContactDto>({
    moduleId: "platform-contacts",
    entityNounPlural: "platform contacts",
    defaultFilename: "platform_contacts_import_template.csv",
    fields: [
      {
        key: "contactId",
        label: "Contact ID",
        transfer: "export-only",
        extract: (contact) => contact.id,
      },
      {
        key: "name",
        label: "Name",
        aliases: ["Full Name"],
        required: true,
        importRequired: true,
        sample: "Jane Doe",
        extract: (contact) => contact.name || "",
        validate: z.string().trim().min(1).max(160),
      },
      {
        key: "email",
        label: "Email",
        aliases: ["Email Address"],
        sample: "jane@example.com",
        extract: (contact) => contact.email || "",
        validate: z.string().trim().email().max(255),
      },
      {
        key: "phone",
        label: "Phone",
        aliases: ["Phone Number"],
        sample: "+15550001111",
        extract: (contact) => contact.phone || "",
        parse: (raw) => raw.trim().replace(/^'+/, ""),
        validate: z.string().trim().max(32),
      },
      {
        key: "kind",
        label: "Kind",
        sample: "external",
        extract: (contact) => contact.kind,
        validate: platformContactKindSchema,
      },
      {
        key: "workspaceId",
        label: "Workspace",
        aliases: ["Workspace ID", "WorkspaceId"],
        extract: (contact) => contact.workspaceId || "",
        validate: z.string().trim().max(100),
      },
      {
        key: "tags",
        label: "Tags",
        transfer: "export-only",
        extract: (contact) => (contact.tags ?? []).map((tag) => tag.label).join("; "),
      },
      {
        key: "notes",
        label: "Notes",
        extract: (contact) => contact.notes || "",
        validate: z.string().trim(),
      },
    ],
  });
