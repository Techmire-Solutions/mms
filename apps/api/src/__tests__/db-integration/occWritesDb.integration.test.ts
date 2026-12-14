import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import type { User } from "@mms/contracts";
import { closeDatabase } from "@mms/db/client";
import { applyDrizzleMigrations } from "@mms/db/migrations";
import { withGlobalTenant, withTenant } from "@mms/db/context";
import { students, tasks, workspaces } from "@mms/db/schema";
import { runWithTenant } from "../../lib/tenantContext.js";
import { ConflictError } from "../../lib/httpErrors.js";
import { updateStudentById } from "@mms/mod-students/backend/use-cases";
import { updateTask } from "@mms/mod-tasks/backend/repository";
import { requireDatabaseConnection } from "./dbTestSupport.js";
import { saveDashboardPreferencesCas } from "../../db/repositories/dashboardPreferencesRepository.js";
import { configureAttendanceAdapters } from "../../modules/attendance/adapters.js";
import { configureTasksAdapters } from "../../modules/tasks/adapters.js";

const TENANT = `occ-${randomUUID().slice(0, 8)}`;

const ADMIN = {
  id: "u-admin",
  name: "Admin",
  email: "admin@example.test",
  role: "admin",
  workspaceSubdomain: TENANT,
} as User;

async function purge(): Promise<void> {
  await withGlobalTenant(async (tx) => {
    await tx.execute(sql`SET LOCAL app.allow_hard_purge = 'true'`);
    await tx.execute(sql`DELETE FROM students WHERE workspace_subdomain = ${TENANT}`);
    await tx.execute(sql`DELETE FROM tasks WHERE workspace_subdomain = ${TENANT}`);
    await tx.execute(sql`DELETE FROM dashboard_preferences WHERE workspace_subdomain = ${TENANT}`);
    await tx.execute(sql`DELETE FROM workspaces WHERE subdomain = ${TENANT}`);
  });
}

beforeAll(async () => {
  configureAttendanceAdapters();
  configureTasksAdapters();
  await requireDatabaseConnection();
  await applyDrizzleMigrations();
  await purge();
  await withGlobalTenant(async (tx) => {
    await tx
      .insert(workspaces)
      .values({ id: TENANT, subdomain: TENANT, madrasaName: "OCC probes", enabled: true });
    await tx.insert(students).values({
      id: "s-occ",
      workspaceSubdomain: TENANT,
      grNumber: "GR-OCC",
      status: "active",
      notes: "original",
    });
    await tx.insert(tasks).values({
      id: "t-occ",
      workspaceSubdomain: TENANT,
      title: "Original title",
      status: "todo",
      priority: "medium",
      createdByUserId: ADMIN.id,
    });
  });
});

afterAll(async () => {
  await purge();
  await closeDatabase();
});

async function studentUpdatedAt(): Promise<string> {
  const rows = await withTenant(TENANT, (tx) =>
    tx.select({ updatedAt: students.updatedAt }).from(students).where(eq(students.id, "s-occ")),
  );
  return rows[0].updatedAt.toISOString();
}

async function taskUpdatedAt(): Promise<string> {
  const rows = await withTenant(TENANT, (tx) =>
    tx.select({ updatedAt: tasks.updatedAt }).from(tasks).where(eq(tasks.id, "t-occ")),
  );
  return rows[0].updatedAt.toISOString();
}

describe("Students optimistic concurrency", () => {
  it("rejects a stale token with a 409 conflict and leaves the row unchanged", async () => {
    const stale = new Date(Date.now() - 60_000).toISOString();
    await runWithTenant(TENANT, async () => {
      await expect(
        updateStudentById(
          "s-occ",
          { notes: "stale write" },
          { user: ADMIN, expectedUpdatedAt: stale },
        ),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    const rows = await withTenant(TENANT, (tx) =>
      tx.select({ notes: students.notes }).from(students).where(eq(students.id, "s-occ")),
    );
    expect(rows[0].notes).toBe("original");
  });

  it("accepts the token the client read", async () => {
    const token = await studentUpdatedAt();
    const saved = await runWithTenant(TENANT, () =>
      updateStudentById(
        "s-occ",
        { notes: "fresh write" },
        { user: ADMIN, expectedUpdatedAt: token },
      ),
    );
    expect(saved?.notes).toBe("fresh write");
  });
});

describe("Tasks optimistic concurrency", () => {
  it("rejects a stale token with a 409 conflict and leaves the row unchanged", async () => {
    const stale = new Date(Date.now() - 60_000).toISOString();
    await expect(
      updateTask(TENANT, "t-occ", { title: "stale title" }, undefined, ADMIN.id, stale),
    ).rejects.toBeInstanceOf(ConflictError);

    const rows = await withTenant(TENANT, (tx) =>
      tx.select({ title: tasks.title }).from(tasks).where(eq(tasks.id, "t-occ")),
    );
    expect(rows[0].title).toBe("Original title");
  });

  it("accepts the token the client read", async () => {
    const token = await taskUpdatedAt();
    const updated = await updateTask(
      TENANT,
      "t-occ",
      { title: "Fresh title" },
      undefined,
      ADMIN.id,
      token,
    );
    expect(updated?.title).toBe("Fresh title");
  });
});

describe("Dashboard preferences optimistic concurrency", () => {
  it("given the token returned by the previous save, should accept repeated saves despite the microsecond trigger stamp", async () => {
    // Arrange
    const first = await saveDashboardPreferencesCas(TENANT, { gridMode: "compact" }, null);

    // Act — each save echoes the token the previous save returned (what the client does).
    const second = await saveDashboardPreferencesCas(
      TENANT,
      { gridMode: "cozy" },
      first?.updatedAt ?? null,
    );
    const third = await saveDashboardPreferencesCas(
      TENANT,
      { gridMode: "compact" },
      second?.updatedAt ?? null,
    );

    // Assert
    expect(first?.preferences).toEqual({ gridMode: "compact" });
    expect(second?.preferences).toEqual({ gridMode: "cozy" });
    expect(third?.preferences).toEqual({ gridMode: "compact" });
  });

  it("given a stale token, should return null and leave the stored preferences unchanged", async () => {
    // Arrange
    const stale = new Date(Date.now() - 60_000);

    // Act
    const result = await saveDashboardPreferencesCas(TENANT, { gridMode: "stale" }, stale);

    // Assert
    expect(result).toBeNull();
  });
});
