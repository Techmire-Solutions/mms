import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { SessionSchema, normalizeClassFacultyRoles } from "@mms/contracts";
import { closeDatabase } from "@mms/db/client";
import { applyDrizzleMigrations } from "@mms/db/migrations";
import { withTenant } from "@mms/db/context";
import {
  contactPhones,
  contacts,
  enrollments,
  faculty,
  facultyEmployments,
  sectionStaffAssignments,
  sessionClassTimetablePeriodStaff,
  sessionClassTimetablePeriods,
  sessionFaculty,
  students,
  workspaces,
} from "@mms/db/schema";
import { saveSession } from "../../repository/db/sessionRepositoryPersist.js";
import { listSessionMessageRecipients } from "../../repository/db/sessionMessageRecipientsRepository.js";
import { requireDatabaseConnection } from "./dbTestSupport.js";

/**
 * Session audience recipients against real PostgreSQL: the three audiences resolve the related
 * contacts (faculty employment contact / student contact), dedupe them, and exclude soft-deleted
 * or address-less contacts and released enrollments.
 */
const TENANT = "ses-message-recipients-test";
const TENANT_OTHER = "ses-message-recipients-other";
const SESSION_ID = "ses-msg-1";
const TODAY = "2026-06-15";

type Person = { contactId: string; facultyId: string; employmentId: string; name: string };

const people: Record<string, Person> = {
  faculty: {
    contactId: "c-fac",
    facultyId: "f-fac",
    employmentId: "emp-fac",
    name: "Session Faculty",
  },
  classTeacher: {
    contactId: "c-cls",
    facultyId: "f-cls",
    employmentId: "emp-cls",
    name: "Class Teacher",
  },
  sectionTeacher: {
    contactId: "c-sec",
    facultyId: "f-sec",
    employmentId: "emp-sec",
    name: "Section Teacher",
  },
  periodTeacher: {
    contactId: "c-per",
    facultyId: "f-per",
    employmentId: "emp-per",
    name: "Period Teacher",
  },
  assistant: {
    contactId: "c-ast",
    facultyId: "f-ast",
    employmentId: "emp-ast",
    name: "Assistant Teacher",
  },
  unreachable: {
    contactId: "c-none",
    facultyId: "f-none",
    employmentId: "emp-none",
    name: "No Address",
  },
};

async function purgeTenant(tenant: string): Promise<void> {
  await withTenant(tenant, async (tx) => {
    await tx.execute(sql`SET LOCAL app.allow_hard_purge = 'true'`);
    await tx.delete(workspaces).where(eq(workspaces.subdomain, tenant));
  });
}

beforeAll(async () => {
  await requireDatabaseConnection();
  await applyDrizzleMigrations();
  await purgeTenant(TENANT);
  await purgeTenant(TENANT_OTHER);

  await withTenant(TENANT, async (tx) => {
    await tx.insert(workspaces).values({
      id: TENANT,
      subdomain: TENANT,
      madrasaName: "Recipients",
      enabled: true,
      timezone: "UTC",
    });

    const contactRows = [
      ...Object.values(people),
      { contactId: "c-stud", name: "Enrolled Student" },
      { contactId: "c-stud-deleted", name: "Archived Student" },
      { contactId: "c-stud-left", name: "Cancelled Student" },
    ];
    await tx.insert(contacts).values(
      contactRows.map((person) => ({
        id: person.contactId,
        workspaceSubdomain: TENANT,
        firstName: person.name,
        name: person.name,
      })),
    );

    await tx.insert(contactPhones).values(
      Object.values(people)
        .filter((person) => person.contactId !== people.unreachable.contactId)
        .map((person, index) => ({
          id: `phone-${person.contactId}`,
          workspaceSubdomain: TENANT,
          contactId: person.contactId,
          // Distinct E.164 numbers: the workspace unique index covers the normalized number.
          number: `+92300000${String(index + 10).padStart(4, "0")}`,
          isPrimary: true,
        })),
    );
    await tx.insert(contactPhones).values([
      { id: "phone-c-stud", workspaceSubdomain: TENANT, contactId: "c-stud", number: "+923111" },
      {
        id: "phone-c-stud-deleted",
        workspaceSubdomain: TENANT,
        contactId: "c-stud-deleted",
        number: "+923222",
      },
      {
        id: "phone-c-stud-left",
        workspaceSubdomain: TENANT,
        contactId: "c-stud-left",
        number: "+923333",
      },
    ]);

    await tx.insert(facultyEmployments).values(
      Object.values(people).map((person) => ({
        id: person.employmentId,
        workspaceSubdomain: TENANT,
        contactId: person.contactId,
        employeeId: `E-${person.facultyId}`,
        employmentStartDate: "2020-01-01",
        status: "active",
      })),
    );
    await tx.insert(faculty).values(
      Object.values(people).map((person) => ({
        id: person.facultyId,
        workspaceSubdomain: TENANT,
        employmentId: person.employmentId,
      })),
    );

    await tx.insert(students).values([
      {
        id: "stud-1",
        workspaceSubdomain: TENANT,
        contactId: "c-stud",
        grNumber: "gr-1",
        status: "active",
      },
      {
        id: "stud-deleted",
        workspaceSubdomain: TENANT,
        contactId: "c-stud-deleted",
        grNumber: "gr-2",
        status: "active",
        deletedAt: new Date(),
      },
      {
        id: "stud-left",
        workspaceSubdomain: TENANT,
        contactId: "c-stud-left",
        grNumber: "gr-3",
        status: "active",
      },
    ]);
  });

  await saveSession(
    TENANT,
    SessionSchema.parse({
      id: SESSION_ID,
      name: "Messaging Session",
      status: "open",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      classes: [
        {
          id: "cls-1",
          name: "Class A",
          facultyId: people.classTeacher.facultyId,
          facultyRoles: normalizeClassFacultyRoles(undefined, {
            facultyId: people.classTeacher.facultyId,
            facultyName: people.classTeacher.name,
          }),
          sections: [{ id: "sec-1", name: "A", capacity: 30 }],
          timetables: [{ id: "tt-1", date: TODAY, periods: [] }],
        },
      ],
    }),
  );

  await withTenant(TENANT, async (tx) => {
    await tx.insert(sessionFaculty).values([
      {
        id: "sf-fac",
        workspaceSubdomain: TENANT,
        sessionId: SESSION_ID,
        facultyId: people.faculty.facultyId,
        role: "coordinator",
        status: "active",
      },
      {
        id: "sf-none",
        workspaceSubdomain: TENANT,
        sessionId: SESSION_ID,
        facultyId: people.unreachable.facultyId,
        role: "coordinator",
        status: "active",
      },
    ]);
    await tx.insert(sectionStaffAssignments).values({
      id: "assignment-1",
      workspaceSubdomain: TENANT,
      sectionId: "sec-1",
      facultyId: people.sectionTeacher.facultyId,
      role: "class_teacher",
      startOn: TODAY,
    });
    await tx.insert(sessionClassTimetablePeriods).values({
      id: "per-1",
      workspaceSubdomain: TENANT,
      timetableId: "tt-1",
      startTime: "08:00",
      endTime: "09:00",
      facultyId: people.periodTeacher.facultyId,
    });
    await tx.insert(sessionClassTimetablePeriodStaff).values({
      id: "perstaff-1",
      workspaceSubdomain: TENANT,
      periodId: "per-1",
      facultyId: people.assistant.facultyId,
      role: "assistant",
    });
    await tx.insert(enrollments).values([
      {
        id: "enr-live",
        workspaceSubdomain: TENANT,
        studentId: "stud-1",
        sessionId: SESSION_ID,
        classId: "cls-1",
        status: "pending",
      },
      {
        id: "enr-deleted",
        workspaceSubdomain: TENANT,
        studentId: "stud-deleted",
        sessionId: SESSION_ID,
        classId: "cls-1",
        status: "pending",
        deletedAt: new Date(),
      },
      {
        id: "enr-left",
        workspaceSubdomain: TENANT,
        studentId: "stud-left",
        sessionId: SESSION_ID,
        classId: "cls-1",
        status: "cancelled",
      },
    ]);
  });

  // A second workspace with the SAME session id and its own faculty contact: the audience
  // queries must never cross the tenant boundary.
  await withTenant(TENANT_OTHER, async (tx) => {
    await tx.insert(workspaces).values({
      id: TENANT_OTHER,
      subdomain: TENANT_OTHER,
      madrasaName: "Recipients other",
      enabled: true,
      timezone: "UTC",
    });
    await tx.insert(contacts).values({
      id: "c-other",
      workspaceSubdomain: TENANT_OTHER,
      firstName: "Other Tenant",
      name: "Other Tenant Person",
    });
    await tx.insert(contactPhones).values({
      id: "phone-c-other",
      workspaceSubdomain: TENANT_OTHER,
      contactId: "c-other",
      number: "+923999999999",
      isPrimary: true,
    });
    await tx.insert(facultyEmployments).values({
      id: "emp-other",
      workspaceSubdomain: TENANT_OTHER,
      contactId: "c-other",
      employeeId: "E-other",
      employmentStartDate: "2020-01-01",
      status: "active",
    });
    await tx.insert(faculty).values({
      id: "f-other",
      workspaceSubdomain: TENANT_OTHER,
      employmentId: "emp-other",
    });
  });
  await saveSession(
    TENANT_OTHER,
    SessionSchema.parse({
      id: SESSION_ID,
      name: "Other Tenant Session",
      status: "open",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    }),
  );
  await withTenant(TENANT_OTHER, async (tx) => {
    await tx.insert(sessionFaculty).values({
      id: "sf-other",
      workspaceSubdomain: TENANT_OTHER,
      sessionId: SESSION_ID,
      facultyId: "f-other",
      role: "coordinator",
      status: "active",
    });
  });
});

afterAll(async () => {
  try {
    await purgeTenant(TENANT);
    await purgeTenant(TENANT_OTHER);
  } finally {
    await closeDatabase();
  }
});

describe("session message recipients (real Postgres)", () => {
  it("resolves active session faculty and drops a contact with no phone or email", async () => {
    const recipients = await listSessionMessageRecipients(TENANT, SESSION_ID, "faculty", TODAY);

    expect(recipients.map((row) => row.name)).toEqual([people.faculty.name]);
    expect(recipients[0]?.phone).toBeTruthy();
  });

  it("resolves only live, seat-holding enrollments", async () => {
    const recipients = await listSessionMessageRecipients(TENANT, SESSION_ID, "students", TODAY);

    expect(recipients.map((row) => row.name)).toEqual(["Enrolled Student"]);
    expect(recipients[0]).toMatchObject({ id: "c-stud", phone: "+923111" });
  });

  it("resolves class, section and timetable teachers as one deduped audience", async () => {
    const recipients = await listSessionMessageRecipients(TENANT, SESSION_ID, "teachers", TODAY);

    expect(recipients.map((row) => row.name).sort()).toEqual(
      [people.classTeacher, people.sectionTeacher, people.periodTeacher, people.assistant]
        .map((person) => person.name)
        .sort(),
    );
  });

  it("never leaks another tenant's recipients for the same session id", async () => {
    const ours = await listSessionMessageRecipients(TENANT, SESSION_ID, "faculty", TODAY);
    expect(ours.map((row) => row.name)).not.toContain("Other Tenant Person");

    const theirs = await listSessionMessageRecipients(TENANT_OTHER, SESSION_ID, "faculty", TODAY);
    expect(theirs.map((row) => row.name)).toEqual(["Other Tenant Person"]);
  });

  it("returns no recipients for an unrelated session id", async () => {
    const recipients = await listSessionMessageRecipients(
      TENANT,
      "ses-does-not-exist",
      "students",
      TODAY,
    );

    expect(recipients).toEqual([]);
  });
});
