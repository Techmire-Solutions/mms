import { createPlatformContact, updatePlatformContact } from "@mms/mod-contacts/backend/repository";
import { logger } from "../../lib/logger.js";

/**
 * Links an existing platform contact (when selected in the onboarding wizard) or
 * creates a `workspace_admin` contact in `platform_contacts` for the new madrasa.
 * Best-effort: never fails workspace creation if the directory sync errors.
 */
export async function syncOnboardedAdminPlatformContact(
  input: {
    platformContactId?: string;
    adminName: string;
    email: string;
    adminPhone?: string;
    adminGender: "male" | "female";
  },
  subdomain: string,
): Promise<void> {
  try {
    const cleanPhone = input.adminPhone?.trim() || null;
    if (input.platformContactId) {
      const updated = await updatePlatformContact(input.platformContactId, {
        name: input.adminName.trim(),
        email: input.email.trim(),
        ...(cleanPhone ? { phone: cleanPhone } : {}),
        gender: input.adminGender,
        kind: "workspace_admin",
        workspaceId: subdomain,
      });
      if (updated) return;
    }
    await createPlatformContact({
      name: input.adminName.trim(),
      email: input.email.trim(),
      phone: cleanPhone,
      gender: input.adminGender,
      kind: "workspace_admin",
      workspaceId: subdomain,
      tags: [],
    });
  } catch (err) {
    logger.warn(
      { err, subdomain, platformContactId: input.platformContactId },
      "Failed to sync onboarded workspace admin to platform_contacts",
    );
  }
}
