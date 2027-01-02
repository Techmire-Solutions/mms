import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { resolveFamilyContactId, type Contact } from "@mms/contracts";
import { closeDatabase } from "@mms/db/client";
import { withTenant } from "@mms/db/context";
import { workspaces } from "@mms/db/schema";
import { findStudentsByIds } from "@mms/mod-billing/backend/deps";
import { contactUseCases } from "@mms/mod-contacts/backend/use-cases";
import { studentUseCases } from "@mms/mod-students/backend/use-cases";
import { runWithTenant } from "../../lib/tenantContext.js";
import { configureBillingAdapters } from "../../modules/billing/adapters.js";
import { configureEnrollmentsAdapters } from "../../modules/enrollments/adapters.js";
import { configureStudentsAdapters } from "../../modules/students/adapters.js";
import { requireDatabaseConnection } from "./dbTestSupport.js";

const TENANT = "family-invoice-recipient";
const FATHER = "fir-father";
const MOTHER = "fir-mother";
const GUARDIAN = "fir-guardian";

type Link = { contactId: string; relationship: "Parent" | "Guardian" };

const father: Link = { contactId: FATHER, relationship: "Parent" };
const mother: Link = { contactId: MOTHER, relationship: "Parent" };
const guardian: Link = { contactId: GUARDIAN, relationship: "Guardian" };

function person(id: string, gender: string, links: Link[] = []): Contact {
  return {
    id,
    firstName: id,
    lastName: "Test",
    name: `${id} Test`,
    gender,
    relationshipContacts: links.map((link) => ({ ...link, name: link.contactId })),
  } as Contact;
}

async function cleanup(): Promise<void> {
  await withTenant(TENANT, async (tx) => {
    await tx.execute(sql`SET LOCAL app.allow_hard_purge = 'true'`);
    await tx.delete(workspaces).where(eq(workspaces.subdomain, TENANT));
  });
}

beforeAll(async () => {
  configureEnrollmentsAdapters();
  configureStudentsAdapters();
  configureBillingAdapters();
  await requireDatabaseConnection();
  await cleanup();
  await withTenant(TENANT, (tx) =>
    tx
      .insert(workspaces)
      .values({ id: TENANT, subdomain: TENANT, madrasaName: TENANT, enabled: true }),
  );
  await runWithTenant(TENANT, async () => {
    await contactUseCases.upsertContact(person(FATHER, "male"));
    await contactUseCases.upsertContact(person(MOTHER, "female"));
    await contactUseCases.upsertContact(person(GUARDIAN, "male"));
  });
});

afterAll(async () => {
  try {
    await cleanup();
  } finally {
    await closeDatabase();
  }
});

describe("invoice family contact (Postgres)", () => {
  // The student form stores parent links on the student's contact, never on the student row.
  it.each<[string, Link[], string | null]>([
    ["mother", [mother], MOTHER],
    ["father-mother", [mother, father], FATHER],
    ["guardian", [guardian], GUARDIAN],
    ["all", [father, mother, guardian], GUARDIAN],
    ["nobody", [], null],
  ])("resolves the family contact from contact links: %s", async (key, links, expected) => {
    const contactId = `fir-student-${key}`;
    const studentId = `fir-row-${key}`;
    await runWithTenant(TENANT, async () => {
      await contactUseCases.upsertContact(person(contactId, "male", links));
      await studentUseCases.createStudent({ id: studentId, contactId, status: "active" } as never);
    });

    const [student] = await runWithTenant(TENANT, () => findStudentsByIds(TENANT, [studentId]));

    expect(resolveFamilyContactId(student)).toBe(expected ?? contactId);
  });
});
