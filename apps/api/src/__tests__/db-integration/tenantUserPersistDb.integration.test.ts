import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq, sql } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  initializeDatabaseConnection,
  pingDatabase,
  closeDatabase,
  beginLongLivedTenantTransaction,
} from "@mms/db/client";
import { workspaces, tenantUsers, userModulePreferences } from "@mms/db/schema";
import {
  activateInvitedTenantUserRow,
  findTenantUserRowById,
  insertTenantUserRow,
  listAllTenantUsersByWorkspace,
  listTenantUsersByWorkspace,
  listTenantUsersPage,
  restoreTenantUserRow,
  softDeleteTenantUserRow,
  updateTenantUserRowById,
  upsertTenantUsersBatch,
  usersRepository,
} from "@mms/mod-iam/backend/tenant/repository";
import {
  deleteUserByIdHelper,
  updateWorkspaceUserHelper,
} from "@mms/mod-iam/backend/tenant/use-cases/userMutationUseCases";
import { restoreUserByIdHelper } from "@mms/mod-iam/backend/tenant/use-cases/userLifecycleUseCases";
import {
  getUserModulePreferencesRow,
  upsertUserModulePreferencesWithOcc,
} from "@mms/mod-iam/backend/tenant/repository/db/userModulePreferencesRepository";
import { runWithTenant } from "@mms/be-core/http";
import type { TenantUserRow } from "@mms/mod-iam/backend/tenant/repository";
import { configureIamUsersAdapters } from "../../modules/iam/userAdapters.js";

configureIamUsersAdapters();

const TEST_SUBDOMAIN = "perf-parity-users";
const LOCK_TEST_SUBDOMAIN = "perf-parity-users-lock";

/** Backend root from this test file (src/__tests__/db-integration -> backend). */
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
function applyDatabaseUrlFromEnvFile(): void {
  if (process.env.DATABASE_URL) return;
  try {
    const content = readFileSync(join(backendRoot, ".env"), "utf-8");
    const match = content.match(/^DATABASE_URL\s*=\s*"?([^"\n]+)"?$/m);
    if (match) process.env.DATABASE_URL = match[1].trim();
  } catch {
    // no .env present — loadServerConfig will use its test default
  }
}

let dbAvailable = false;

beforeAll(async () => {
  applyDatabaseUrlFromEnvFile();
  initializeDatabaseConnection();
  dbAvailable = await pingDatabase();
  if (!dbAvailable) return;

  const preCleanupTx = await beginLongLivedTenantTransaction(null, { allowGlobal: true });
  try {
    await preCleanupTx.tx.execute(sql`SET LOCAL app.allow_hard_purge = 'true'`);
    await preCleanupTx.tx
      .delete(userModulePreferences)
      .where(eq(userModulePreferences.workspaceSubdomain, TEST_SUBDOMAIN));
    await preCleanupTx.tx
      .delete(tenantUsers)
      .where(eq(tenantUsers.workspaceSubdomain, TEST_SUBDOMAIN));
    await preCleanupTx.tx
      .delete(tenantUsers)
      .where(eq(tenantUsers.workspaceSubdomain, LOCK_TEST_SUBDOMAIN));
    await preCleanupTx.tx.delete(workspaces).where(eq(workspaces.subdomain, TEST_SUBDOMAIN));
    await preCleanupTx.tx.delete(workspaces).where(eq(workspaces.subdomain, LOCK_TEST_SUBDOMAIN));
    await preCleanupTx.commit();
  } catch {
    await preCleanupTx.rollback().catch(() => undefined);
  }

  const seedTx = await beginLongLivedTenantTransaction(null, { allowGlobal: true });
  try {
    await seedTx.tx.insert(workspaces).values({
      id: "ws-perf-parity-users",
      subdomain: TEST_SUBDOMAIN,
      madrasaName: "Perf Parity Users",
      enabled: true,
    });
    // Existing user that the batch will update (with a stored credential).
    await seedTx.tx.insert(tenantUsers).values({
      id: "user-existing",
      workspaceSubdomain: TEST_SUBDOMAIN,
      loginEmail: "existing@example.com",
      passwordHash: "stored-hash",
      name: "Old Name",
      role: "assistant_teacher",
      updatedAt: new Date(),
    });
    await seedTx.commit();
  } catch (error) {
    await seedTx.rollback().catch(() => undefined);
    throw error;
  }
});

afterAll(async () => {
  if (dbAvailable) {
    const cleanupTx = await beginLongLivedTenantTransaction(null, { allowGlobal: true });
    try {
      await cleanupTx.tx.execute(sql`SET LOCAL app.allow_hard_purge = 'true'`);
      await cleanupTx.tx
        .delete(userModulePreferences)
        .where(eq(userModulePreferences.workspaceSubdomain, TEST_SUBDOMAIN));
      await cleanupTx.tx
        .delete(tenantUsers)
        .where(eq(tenantUsers.workspaceSubdomain, TEST_SUBDOMAIN));
      await cleanupTx.tx
        .delete(tenantUsers)
        .where(eq(tenantUsers.workspaceSubdomain, LOCK_TEST_SUBDOMAIN));
      await cleanupTx.tx.delete(workspaces).where(eq(workspaces.subdomain, TEST_SUBDOMAIN));
      await cleanupTx.tx.delete(workspaces).where(eq(workspaces.subdomain, LOCK_TEST_SUBDOMAIN));
      await cleanupTx.commit();
    } catch {
      await cleanupTx.rollback().catch(() => undefined);
    }
  }
  await closeDatabase();
});

describe("upsertTenantUsersBatch batched upsert parity", () => {
  it("updates existing users (preserving credentials) and inserts new users", async (ctx) => {
    if (!dbAvailable) {
      ctx.skip();
      return;
    }

    const batch: TenantUserRow[] = [
      {
        id: "user-existing",
        workspaceSubdomain: TEST_SUBDOMAIN,
        loginEmail: "existing@example.com",
        // Empty passwordHash must fall back to the stored credential.
        passwordHash: "",
        name: "New Name",
        role: "admin",
      },
      {
        id: "user-new",
        workspaceSubdomain: TEST_SUBDOMAIN,
        loginEmail: "new@example.com",
        passwordHash: "new-hash",
        name: "New User",
        role: "assistant_teacher",
      },
    ];

    await upsertTenantUsersBatch(TEST_SUBDOMAIN, batch);

    const verifyTx = await beginLongLivedTenantTransaction(null, { allowGlobal: true });
    try {
      const rows = await verifyTx.tx
        .select()
        .from(tenantUsers)
        .where(eq(tenantUsers.workspaceSubdomain, TEST_SUBDOMAIN));
      const byId = new Map(rows.map((r) => [r.id, r]));

      // Existing user updated in place (not duplicated); new user inserted.
      expect(rows.length).toBe(2);
      expect(byId.get("user-existing")?.name).toBe("New Name");
      expect(byId.get("user-existing")?.role).toBe("admin");
      // Empty passwordHash fell back to the stored credential.
      expect(byId.get("user-existing")?.passwordHash).toBe("stored-hash");
      // Workspace preserved.
      expect(byId.get("user-existing")?.workspaceSubdomain).toBe(TEST_SUBDOMAIN);

      expect(byId.get("user-new")?.loginEmail).toBe("new@example.com");
      expect(byId.get("user-new")?.passwordHash).toBe("new-hash");

      await verifyTx.commit();
    } catch (error) {
      await verifyTx.rollback().catch(() => undefined);
      throw error;
    }
  });
});

describe("FORCE RLS soft-delete, restore, activation & single-row writes", () => {
  it("lists trashed users under FORCE RLS, restores with sextuple attribution, and activates invited users", async (ctx) => {
    if (!dbAvailable) {
      ctx.skip();
      return;
    }

    const userId = "user-rls-lifecycle";
    await insertTenantUserRow(TEST_SUBDOMAIN, {
      id: userId,
      workspaceSubdomain: TEST_SUBDOMAIN,
      loginEmail: "rls-lifecycle@example.com",
      passwordHash: "hash-1",
      name: "RLS Lifecycle User",
      role: "teacher",
      status: "inactive",
      mustChangePassword: true,
    });

    // Activate invited user -> flips status to active
    const activated = await activateInvitedTenantUserRow(TEST_SUBDOMAIN, userId, "hash-2");
    expect(activated).toBe(true);
    const activeRow = await findTenantUserRowById(TEST_SUBDOMAIN, userId);
    expect(activeRow?.status).toBe("active");
    expect(activeRow?.mustChangePassword).toBe(false);

    // Soft-delete with reason -> visible only when includeDeleted: true
    const deleted = await softDeleteTenantUserRow(TEST_SUBDOMAIN, userId, "u-admin", {
      deletionReason: "left-school",
    });
    expect(deleted).toBe(true);

    const trashedPage = await listTenantUsersPage(TEST_SUBDOMAIN, {
      page: 1,
      limit: 50,
      includeDeleted: true,
    });
    expect(trashedPage.rows.some((r) => r.id === userId)).toBe(true);

    const trashedList = await listTenantUsersByWorkspace(TEST_SUBDOMAIN, { includeDeleted: true });
    expect(trashedList.some((r) => r.id === userId)).toBe(true);

    const allRows = await listAllTenantUsersByWorkspace(TEST_SUBDOMAIN);
    expect(allRows.some((r) => r.id === userId)).toBe(true);

    const foundDeleted = await findTenantUserRowById(TEST_SUBDOMAIN, userId, {
      includeDeleted: true,
    });
    expect(foundDeleted?.deletedBy).toBe("u-admin");
    expect(foundDeleted?.deletionReason).toBe("left-school");

    // Restore under FORCE RLS -> stamps restoredAt & restoredBy, clears deletedAt/deletedBy/deletionReason
    const restored = await restoreTenantUserRow(TEST_SUBDOMAIN, userId, "u-restorer");
    expect(restored).toBe(true);
    const restoredRow = await findTenantUserRowById(TEST_SUBDOMAIN, userId);
    expect(restoredRow?.deletedAt).toBeNull();
    expect(restoredRow?.deletedBy).toBeNull();
    expect(restoredRow?.restoredBy).toBe("u-restorer");
    expect(restoredRow?.restoredAt).toBeTruthy();

    // OCC compare-and-set on updateTenantUserRowById
    const staleDate = new Date("2020-01-01T00:00:00.000Z");
    const conflictRes = await updateTenantUserRowById(
      TEST_SUBDOMAIN,
      userId,
      { role: "registrar" },
      { expectedUpdatedAt: staleDate },
    );
    expect(conflictRes.status).toBe("conflict");

    const okRes = await updateTenantUserRowById(
      TEST_SUBDOMAIN,
      userId,
      { role: "registrar" },
      { expectedUpdatedAt: restoredRow?.updatedAt ? String(restoredRow.updatedAt) : undefined },
    );
    expect(okRes.status).toBe("updated");
    const updatedRow = await findTenantUserRowById(TEST_SUBDOMAIN, userId);
    expect(updatedRow?.role).toBe("registrar");
  });

  it("serializes concurrent last-admin deletes via pg_advisory_xact_lock so 1 succeeds and 1 fails 403", async (ctx) => {
    if (!dbAvailable) {
      ctx.skip();
      return;
    }

    const seedLockTx = await beginLongLivedTenantTransaction(null, { allowGlobal: true });
    try {
      await seedLockTx.tx.insert(workspaces).values({
        id: "ws-perf-parity-users-lock",
        subdomain: LOCK_TEST_SUBDOMAIN,
        madrasaName: "Perf Parity Users Lock",
        enabled: true,
      });
      await seedLockTx.commit();
    } catch (error) {
      await seedLockTx.rollback().catch(() => undefined);
      throw error;
    }

    await insertTenantUserRow(LOCK_TEST_SUBDOMAIN, {
      id: "user-lock-adm-1",
      workspaceSubdomain: LOCK_TEST_SUBDOMAIN,
      loginEmail: "lock-adm-1@example.com",
      passwordHash: "hash-1",
      name: "Lock Admin 1",
      role: "admin",
      status: "active",
    });
    await insertTenantUserRow(LOCK_TEST_SUBDOMAIN, {
      id: "user-lock-adm-2",
      workspaceSubdomain: LOCK_TEST_SUBDOMAIN,
      loginEmail: "lock-adm-2@example.com",
      passwordHash: "hash-2",
      name: "Lock Admin 2",
      role: "admin",
      status: "active",
    });

    const results = await Promise.allSettled([
      runWithTenant(LOCK_TEST_SUBDOMAIN, () =>
        deleteUserByIdHelper(usersRepository, "user-lock-adm-1", "actor-outside", "super_admin"),
      ),
      runWithTenant(LOCK_TEST_SUBDOMAIN, () =>
        deleteUserByIdHelper(usersRepository, "user-lock-adm-2", "actor-outside", "super_admin"),
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const err = (rejected[0] as PromiseRejectedResult).reason as {
      statusCode?: number;
      type?: string;
    };
    expect(err.statusCode).toBe(403);
    expect(err.type).toBe("last_admin_delete");

    const remainingAdmins = await listTenantUsersByWorkspace(LOCK_TEST_SUBDOMAIN);
    expect(remainingAdmins).toHaveLength(1);
  });

  it("enforces OCC 409 on updateWorkspaceUserHelper, avoids sibling clobbering, detects 23505 restore conflict, and enforces preferences OCC", async (ctx) => {
    if (!dbAvailable) {
      ctx.skip();
      return;
    }

    await insertTenantUserRow(TEST_SUBDOMAIN, {
      id: "user-occ-target",
      workspaceSubdomain: TEST_SUBDOMAIN,
      loginEmail: "occ-target@example.com",
      passwordHash: "hash-occ",
      name: "OCC Target",
      role: "teacher",
      status: "active",
    });
    await insertTenantUserRow(TEST_SUBDOMAIN, {
      id: "user-sibling-a",
      workspaceSubdomain: TEST_SUBDOMAIN,
      loginEmail: "sibling-a@example.com",
      passwordHash: "hash-a",
      name: "Sibling A",
      role: "teacher",
      status: "active",
    });
    await insertTenantUserRow(TEST_SUBDOMAIN, {
      id: "user-sibling-b",
      workspaceSubdomain: TEST_SUBDOMAIN,
      loginEmail: "sibling-b@example.com",
      passwordHash: "hash-b",
      name: "Sibling B",
      role: "teacher",
      status: "active",
    });

    // 1. Stale expectedUpdatedAt through updateWorkspaceUserHelper -> 409 conflict
    await expect(
      runWithTenant(TEST_SUBDOMAIN, () =>
        updateWorkspaceUserHelper(
          usersRepository,
          "user-occ-target",
          { role: "registrar", expectedUpdatedAt: "2020-01-01T00:00:00.000Z" },
          "actor-1",
          "admin",
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 409, type: "conflict" });

    const liveTarget = await findTenantUserRowById(TEST_SUBDOMAIN, "user-occ-target");
    const validUpdated = await runWithTenant(TEST_SUBDOMAIN, () =>
      updateWorkspaceUserHelper(
        usersRepository,
        "user-occ-target",
        {
          role: "registrar",
          expectedUpdatedAt:
            liveTarget?.updatedAt instanceof Date
              ? liveTarget.updatedAt.toISOString()
              : typeof liveTarget?.updatedAt === "string"
                ? new Date(liveTarget.updatedAt).toISOString()
                : undefined,
        },
        "actor-1",
        "admin",
      ),
    );
    expect(validUpdated.role).toBe("registrar");

    // 2. Concurrent single-row updates do not clobber sibling rows
    await Promise.all([
      runWithTenant(TEST_SUBDOMAIN, () =>
        updateWorkspaceUserHelper(
          usersRepository,
          "user-sibling-a",
          { role: "registrar" },
          "actor-1",
          "admin",
        ),
      ),
      runWithTenant(TEST_SUBDOMAIN, () =>
        updateWorkspaceUserHelper(
          usersRepository,
          "user-sibling-b",
          { role: "accountant" },
          "actor-1",
          "admin",
        ),
      ),
    ]);
    const siblingA = await findTenantUserRowById(TEST_SUBDOMAIN, "user-sibling-a");
    const siblingB = await findTenantUserRowById(TEST_SUBDOMAIN, "user-sibling-b");
    expect(siblingA?.role).toBe("registrar");
    expect(siblingB?.role).toBe("accountant");

    // 3. Soft-delete user-restore-deleted, occupy loginEmail with an active user, then restore -> 23505
    await insertTenantUserRow(TEST_SUBDOMAIN, {
      id: "user-restore-deleted",
      workspaceSubdomain: TEST_SUBDOMAIN,
      loginEmail: "dup-restore@example.com",
      passwordHash: "hash-d1",
      name: "Deleted Duplicate",
      role: "teacher",
      status: "active",
    });
    expect(await softDeleteTenantUserRow(TEST_SUBDOMAIN, "user-restore-deleted", "actor-1")).toBe(
      true,
    );
    await insertTenantUserRow(TEST_SUBDOMAIN, {
      id: "user-restore-active",
      workspaceSubdomain: TEST_SUBDOMAIN,
      loginEmail: "dup-restore@example.com",
      passwordHash: "hash-d2",
      name: "Active Occupant",
      role: "teacher",
      status: "active",
    });

    let restoreErr: unknown;
    try {
      await runWithTenant(TEST_SUBDOMAIN, () =>
        restoreUserByIdHelper(usersRepository, "user-restore-deleted", "admin", "actor-1"),
      );
    } catch (err) {
      restoreErr = err;
    }
    expect(restoreErr).toBeDefined();
    const pgCode =
      (restoreErr as { code?: string; cause?: { code?: string } })?.code ??
      (restoreErr as { cause?: { code?: string } })?.cause?.code;
    expect(pgCode).toBe("23505");

    // 4. userModulePreferences OCC conflict vs match
    const initialPrefs = await upsertUserModulePreferencesWithOcc(TEST_SUBDOMAIN, {
      allowSelfRegistration: false,
      requireEmailVerification: true,
      defaultViewLayout: "table",
      workspaceRoles: [],
    });
    expect(initialPrefs.status).toBe("updated");
    const prefsRow = await getUserModulePreferencesRow(TEST_SUBDOMAIN);
    expect(prefsRow).not.toBeNull();

    const stalePrefs = await upsertUserModulePreferencesWithOcc(
      TEST_SUBDOMAIN,
      { allowSelfRegistration: true },
      "2020-01-01T00:00:00.000Z",
    );
    expect(stalePrefs.status).toBe("conflict");

    const okPrefs = await upsertUserModulePreferencesWithOcc(
      TEST_SUBDOMAIN,
      { allowSelfRegistration: true, requireEmailVerification: true },
      prefsRow!.updatedAt,
    );
    expect(okPrefs.status).toBe("updated");
  });
});
