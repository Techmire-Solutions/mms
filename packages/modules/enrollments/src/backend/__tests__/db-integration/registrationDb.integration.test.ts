import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { SessionSchema, type User } from "@mms/contracts";
import { closeDatabase } from "@mms/db/client";
import { applyDrizzleMigrations } from "@mms/db/migrations";
import { withTenant } from "@mms/db/context";
import {
  contactPhones,
  contactRelationships,
  contacts,
  enrollments,
  students,
  workspaces,
} from "@mms/db/schema";
import { createStudent, saveSession, upsertContact } from "../../deps.js";
import { validateNewEnrollmentRules } from "../../use-cases/enrollmentAdmissionRules.js";
import { bulkEnrollStudentsIntoClass } from "../../use-cases/index.js";
import { registrationLinkUseCases } from "../../deps.js";
import { submitPublicRegistration, viewPublicRegistration } from "../../use-cases/index.js";
import { admissionsUseCases } from "../../use-cases/index.js";
import { runWithTenant } from "@mms/be-core/http";
import { daysFromToday, requireDatabaseConnection } from "./dbTestSupport.js";

const TENANT = "registration-test";
const SESSION_START = daysFromToday(180);
const ADMIN = {
  id: "admin-1",
  role: "admin",
  workspaceSubdomain: TENANT,
} as const satisfies Partial<User>;

async function purgeTenant(): Promise<void> {
  await withTenant(TENANT, async (tx) => {
    await tx.execute(sql`SET LOCAL app.allow_hard_purge = 'true'`);
    await tx.delete(workspaces).where(eq(workspaces.subdomain, TENANT));
  });
}

function applicant(overrides: Record<string, string> = {}) {
  return {
    classId: "rg-cls",
    fullName: "Ahmed Raza",
    guardianName: "Raza Khan",
    dateOfBirth: "2018-05-10",
    gender: "male" as const,
    phone: "+92 300 1234567",
    ...overrides,
  };
}

let slug = "";

beforeAll(async () => {
  await requireDatabaseConnection();
  await applyDrizzleMigrations();
  await purgeTenant();
  await withTenant(TENANT, (tx) =>
    tx.insert(workspaces).values({
      id: TENANT,
      subdomain: TENANT,
      madrasaName: "Registration Madrasa",
      enabled: true,
    }),
  );
  await saveSession(
    TENANT,
    SessionSchema.parse({
      id: "rg-ses",
      name: "Hifz 2027",
      status: "open",
      startDate: SESSION_START,
      baseFee: 500,
      classes: [
        {
          id: "rg-cls",
          name: "Darja 1",
          gender: "male",
          minAge: 6,
          maxAge: 12,
          sections: [{ id: "rg-sec", name: "A", capacity: 30 }],
        },
      ],
    }),
  );
  const link = await runWithTenant(TENANT, () =>
    registrationLinkUseCases.save(
      TENANT,
      "rg-ses",
      "rg-link",
      { requiresReview: true, classIds: ["rg-cls"] },
      "admin-1",
    ),
  );
  slug = link.slug;
});

afterAll(async () => {
  try {
    await purgeTenant();
  } finally {
    await closeDatabase();
  }
});

describe("public registration → admissions (real Postgres)", () => {
  it("given a link, should expose only public data with an unguessable slug", async () => {
    // Act
    const view = await viewPublicRegistration(TENANT, slug);

    // Assert
    expect(slug).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(view).toMatchObject({
      madrasaName: "Registration Madrasa",
      sessionName: "Hifz 2027",
      acceptingSubmissions: true,
    });
    expect(view.classes).toEqual([
      {
        id: "rg-cls",
        name: "Darja 1",
        gender: "male",
        minAge: 6,
        maxAge: 12,
        ageCalculationDate: SESSION_START,
        seatsLeft: 30,
      },
    ]);
  });

  it("given eligible, ineligible and duplicate submissions, should store, reject 422 and reject 409", async () => {
    // Act
    const ok = await submitPublicRegistration(TENANT, slug, applicant(), "ip-hash");
    const tooYoung = submitPublicRegistration(
      TENANT,
      slug,
      applicant({ fullName: "Small Child", dateOfBirth: "2024-01-01" }),
      null,
    );
    const duplicate = submitPublicRegistration(TENANT, slug, applicant(), null);

    // Assert
    expect(ok).toMatchObject({
      reference: expect.stringMatching(/^APP-[A-Z0-9]{8}$/),
      status: "submitted",
    });
    await expect(tooYoung).rejects.toMatchObject({
      statusCode: 422,
      type: "registration_ineligible",
      message: "age_below",
    });
    await expect(duplicate).rejects.toMatchObject({ statusCode: 409 });
  });

  it("given reviewer decisions, should require a reject reason and approve into a student + enrollment", async () => {
    // Arrange
    const { items } = await admissionsUseCases.list(TENANT, { sessionId: "rg-ses" });
    const app = items[0];

    // Act
    const rejectWithoutReason = await runWithTenant(TENANT, () =>
      admissionsUseCases.review(TENANT, { ids: [app.id], decision: "reject" }, ADMIN as User),
    ).then(
      () => "accepted",
      (error: unknown) => (error instanceof Error ? error.name : "error"),
    );
    const approved = await runWithTenant(TENANT, () =>
      admissionsUseCases.review(TENANT, { ids: [app.id], decision: "approve" }, ADMIN as User),
    );
    const after = await admissionsUseCases.list(TENANT, { sessionId: "rg-ses" });
    const metrics = await admissionsUseCases.metrics(TENANT, "rg-ses");
    const enrolled = await withTenant(TENANT, (tx) =>
      tx
        .select({ sectionId: enrollments.sectionId })
        .from(enrollments)
        .where(and(eq(enrollments.workspaceSubdomain, TENANT), eq(enrollments.classId, "rg-cls"))),
    );
    const created = await withTenant(TENANT, (tx) =>
      tx
        .select({ contactId: students.contactId })
        .from(students)
        .where(eq(students.workspaceSubdomain, TENANT)),
    );

    // Assert
    expect(rejectWithoutReason).toBe("ZodError");
    expect(approved).toEqual({ updated: 1, failures: [] });
    expect(after.items[0]).toMatchObject({
      status: "approved",
      studentId: expect.any(String),
      enrollmentId: expect.any(String),
      eligibilityReasons: [],
    });
    expect(metrics).toMatchObject({ submitted: 1, approved: 1, enrolled: 1 });
    expect(enrolled).toEqual([{ sectionId: "rg-sec" }]);
    expect(created).toEqual([{ contactId: expect.any(String) }]);
  });
  it("reports FIFO waitlist positions for waitlisted applications of a class", async () => {
    const older = await submitPublicRegistration(
      TENANT,
      slug,
      applicant({ fullName: "Wait Older", phone: "+92 300 7654321" }),
      null,
    );
    const newer = await submitPublicRegistration(
      TENANT,
      slug,
      applicant({ fullName: "Wait Newer", phone: "+92 300 1112233" }),
      null,
    );
    await withTenant(TENANT, async (tx) => {
      await tx.execute(sql`
        UPDATE registration_applications
           SET status = 'waitlisted', created_at = now() - interval '2 minutes'
         WHERE workspace_subdomain = ${TENANT} AND reference = ${older.reference}`);
      await tx.execute(sql`
        UPDATE registration_applications
           SET status = 'waitlisted', created_at = now() - interval '1 minute'
         WHERE workspace_subdomain = ${TENANT} AND reference = ${newer.reference}`);
    });

    const { items } = await admissionsUseCases.list(TENANT, {
      sessionId: "rg-ses",
      status: "waitlisted",
      limit: 100,
    });
    const byReference = new Map(items.map((item) => [item.reference, item]));
    expect(byReference.get(older.reference)?.waitlistPosition).toBe(1);
    expect(byReference.get(newer.reference)?.waitlistPosition).toBe(2);
    expect(items.every((item) => item.status === "waitlisted")).toBe(true);
  });

  it("approves two children of one family that applied with the same phone and email", async () => {
    const shared = {
      guardianName: "Waqar Ali",
      phone: "+92 321 5550002",
      email: "waqar@example.com",
    };
    for (const fullName of ["First Child", "Second Child"]) {
      await submitPublicRegistration(TENANT, slug, applicant({ ...shared, fullName }), null);
    }
    const { items } = await admissionsUseCases.list(TENANT, { sessionId: "rg-ses", limit: 100 });
    const ids = ["First Child", "Second Child"].map(
      (name) => items.find((item) => item.fullName === name)!.id,
    );

    const approve = (id: string) =>
      runWithTenant(TENANT, () =>
        admissionsUseCases.review(TENANT, { ids: [id], decision: "approve" }, ADMIN as User),
      );

    expect(await approve(ids[0]!)).toEqual({ updated: 1, failures: [] });
    // The first child must not be offered as "the existing student" for the second.
    const second = await admissionsUseCases.list(TENANT, { sessionId: "rg-ses", limit: 100 });
    expect(second.items.find((item) => item.id === ids[1])?.matchedStudentId).toBeNull();
    expect(await approve(ids[1]!)).toEqual({ updated: 1, failures: [] });
    const guardians = await withTenant(TENANT, (tx) =>
      tx
        .select({ id: contacts.id })
        .from(contacts)
        .where(and(eq(contacts.workspaceSubdomain, TENANT), eq(contacts.name, "Waqar Ali"))),
    );
    expect(guardians).toHaveLength(1);
    const linked = await withTenant(TENANT, (tx) =>
      tx
        .select({ child: contactRelationships.contactId })
        .from(contactRelationships)
        .where(
          and(
            eq(contactRelationships.workspaceSubdomain, TENANT),
            eq(contactRelationships.relatedContactId, guardians[0]!.id),
          ),
        ),
    );
    expect(new Set(linked.map((row) => row.child)).size).toBe(2);
    const phoneOwners = await withTenant(TENANT, (tx) =>
      tx
        .select({ id: contactPhones.contactId })
        .from(contactPhones)
        .where(
          and(
            eq(contactPhones.workspaceSubdomain, TENANT),
            sql`${contactPhones.number} LIKE '%3215550002'`,
          ),
        ),
    );
    expect(phoneOwners).toEqual([{ id: guardians[0]!.id }]);

    // The same child applying again is offered as the existing student, and never saved twice.
    await withTenant(TENANT, (tx) =>
      tx.execute(sql`UPDATE registration_applications SET phone = '0000000000'
        WHERE workspace_subdomain = ${TENANT} AND id = ${ids[0]!}`),
    );
    const again = await submitPublicRegistration(
      TENANT,
      slug,
      applicant({ ...shared, fullName: "first  child", dateOfBirth: "2018-05-11" }),
      null,
    );
    const { items: later } = await admissionsUseCases.list(TENANT, {
      sessionId: "rg-ses",
      limit: 100,
    });
    const repeat = later.find((item) => item.reference === again.reference)!;
    expect(repeat.matchedStudentId).toEqual(expect.any(String));
    expect(await approve(repeat.id)).toMatchObject({ updated: 0, failures: [{ id: repeat.id }] });
  });
});

describe("staff enrollment rules read the student's own details (real Postgres)", () => {
  /** Gender and birth date live on the contact, so the student row alone has neither. */
  const savedStudent = (name: string, gender: string, dob: string) =>
    runWithTenant(TENANT, async () => {
      const contactId = crypto.randomUUID();
      await upsertContact(
        { id: contactId, name, gender, dob },
        { user: ADMIN, allowMissingRequired: true },
      );
      const { record } = await createStudent(
        { contactId, status: "active", registeredDate: daysFromToday(0) },
        { user: ADMIN },
      );
      return String(record.id);
    });
  const enroll = (studentId: string) =>
    validateNewEnrollmentRules(TENANT, { studentId, sessionId: "rg-ses", classId: "rg-cls" });

  it("accepts a boy of the right age in a boys' class, one by one and in bulk", async () => {
    const boy = await savedStudent("Rule Boy", "Male", "2018-05-10");
    await expect(enroll(boy)).resolves.toBeUndefined();
    await expect(
      runWithTenant(TENANT, () =>
        bulkEnrollStudentsIntoClass(TENANT, {
          studentIds: [boy],
          sessionId: "rg-ses",
          classId: "rg-cls",
          mode: "add",
        } as Parameters<typeof bulkEnrollStudentsIntoClass>[1]),
      ),
    ).resolves.toMatchObject({ succeeded: 1, failed: 0 });
  });

  it("refuses the wrong gender or age and names the rule", async () => {
    const girl = await savedStudent("Rule Girl", "Female", "2018-05-10");
    const adult = await savedStudent("Rule Adult", "Male", "1990-05-10");
    await expect(enroll(girl)).rejects.toMatchObject({
      statusCode: 422,
      details: { reasons: ["gender_mismatch"] },
    });
    await expect(enroll(adult)).rejects.toMatchObject({
      statusCode: 422,
      details: { reasons: ["age_above"] },
    });
  });
});
