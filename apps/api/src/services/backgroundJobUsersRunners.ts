import { buildTenantUrl, type UserTransferEntity } from "@mms/contracts";
import { registerModuleCsvImportJobRunner } from "../lib/registerModuleCsvImportJobRunner.js";
import { throwIfBackgroundJobAborted } from "@mms/be-core/jobs/backgroundJobAbort";
import { usersUseCases } from "@mms/mod-iam/backend/tenant/use-cases/usersUseCases";
import { resolveCurrentTenantRole } from "../lib/currentTenantRole.js";

/**
 * `users:import` background runner — bulk-provisions workspace users in INVITED status.
 */
export function registerUsersImportJobRunner(): void {
  registerModuleCsvImportJobRunner<UserTransferEntity>({
    moduleId: "users",
    entityNounPlural: "users",
    importBatch: async (rows, ctx) => {
      const rowOffset = ctx.sourceRowOffset ?? 0;
      const actorRole = (await resolveCurrentTenantRole(ctx.tenant, ctx.userId))?.trim();
      if (!actorRole) {
        return {
          imported: 0,
          failed: rows.length,
          total: rows.length,
          errors: rows.map((_, i) => ({
            row: rowOffset + i + 1,
            reason: "Actor role is unavailable for bulk user import",
          })),
        };
      }
      const tenantOrigin = buildTenantUrl(ctx.tenant, "/", {
        appDomain: process.env.MMS_APP_DOMAIN || "localhost",
        protocol: process.env.NODE_ENV === "production" ? "https:" : "http:",
      }).replace(/\/$/, "");
      let imported = 0;
      const errors: Array<{ row: number; reason: string }> = [];

      for (let index = 0; index < rows.length; index += 1) {
        throwIfBackgroundJobAborted(ctx.signal);
        const row = rows[index];
        try {
          await usersUseCases.createWorkspaceUser(
            {
              // Contact-less provisioning: the helper derives name/email/phone from the row when
              // `contactId` is empty (the schema brands it required, but the helper treats "" as none).
              contactId: "",
              name: row.name,
              email: row.email,
              role: row.role,
              phone: row.phone,
              status: "inactive",
              setupMethod: "invite",
              twoFactorEnabled: row.twoFactorEnabled ?? false,
            },
            ctx.userId,
            actorRole,
            "127.0.0.1",
            tenantOrigin,
          );
          imported += 1;
        } catch (error) {
          errors.push({
            row: rowOffset + index + 1,
            reason: error instanceof Error ? error.message.slice(0, 300) : "Invalid row",
          });
        }
        if ((index + 1) % 10 === 0 || index + 1 === rows.length) {
          await ctx.updateProgress(index + 1, rows.length);
        }
      }

      return { imported, failed: errors.length, total: rows.length, errors };
    },
  });
}
