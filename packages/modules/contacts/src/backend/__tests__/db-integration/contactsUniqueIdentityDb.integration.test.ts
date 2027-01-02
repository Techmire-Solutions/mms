import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import type { Contact } from "@mms/contracts";
import { runWithTenant } from "@mms/be-core/http";
import { closeDatabase } from "@mms/db/client";
import { withTenant } from "@mms/db/context";
import { contactPhones, workspaces } from "@mms/db/schema";
import { contactUseCases } from "../../use-cases/index.js";
import { requireDatabaseConnection, uniqueTenant } from "./dbTestSupport.js";

const tenant = uniqueTenant("contacts-identity");
const otherTenant = uniqueTenant("contacts-identity-other");

const phone = (number: string, countryCode?: string): Partial<Contact> => ({
  phones: [{ label: "Mobile", number, isPrimary: true, ...(countryCode ? { countryCode } : {}) }],
});
const email = (address: string): Partial<Contact> => ({
  emails: [{ label: "Personal", address, isPrimary: true }],
});

const save = (id: string, values: Partial<Contact>, workspace = tenant) =>
  runWithTenant(workspace, () =>
    contactUseCases.upsertContact({
      id,
      name: `Person ${id}`,
      firstName: `Person ${id}`,
      ...values,
    } as Contact),
  );

/** A phone row written before saves normalized numbers to country code + national number. */
async function saveWithLegacyPhone(id: string, number: string, countryCode: string | null) {
  await save(id, {});
  await withTenant(tenant, async (tx) => {
    await tx.insert(contactPhones).values({
      id: "phone-1",
      workspaceSubdomain: tenant,
      contactId: id,
      number,
      countryCode,
    });
  });
}

beforeAll(async () => {
  await requireDatabaseConnection();
  for (const subdomain of [tenant, otherTenant]) {
    await withTenant(subdomain, async (tx) => {
      await tx
        .insert(workspaces)
        .values({ id: subdomain, subdomain, madrasaName: "Unique identity test", enabled: true });
    });
  }
  await save("owner", {
    cnic: "35202-1234567-1",
    ...phone("0300 1234567", "+92"),
    ...email("Ali@Example.com"),
  });
});

afterAll(async () => {
  try {
    for (const subdomain of [tenant, otherTenant]) {
      await withTenant(subdomain, async (tx) => {
        await tx.execute(sql`SET LOCAL app.allow_hard_purge = 'true'`);
        await tx.delete(workspaces).where(eq(workspaces.subdomain, subdomain));
      });
    }
  } finally {
    await closeDatabase();
  }
});

// Neither workspace has saved a contact form configuration, like a newly created madrasa.
describe("one CNIC, phone number and email per contact (Postgres)", () => {
  it("given blank values on several contacts, should save them all", async () => {
    const blank: Partial<Contact> = { cnic: "", phones: [], emails: [] };
    await expect(save("blank-1", blank)).resolves.toBeTruthy();
    await expect(save("blank-2", blank)).resolves.toBeTruthy();
    await expect(save("blank-3", {})).resolves.toBeTruthy();
  });

  it.each([
    ["the CNIC without dashes", { cnic: "3520212345671" }, "cnic"],
    ["the CNIC in Urdu digits", { cnic: "۳۵۲۰۲-۱۲۳۴۵۶۷-۱" }, "cnic"],
    ["the phone in international form", phone("+92 300 1234567"), "number"],
    ["the phone without its leading zero", phone("3001234567", "+92"), "number"],
    ["the email in other letter case", email(" ali@example.COM "), "address"],
  ])("given %s, should refuse it and name the field", async (_case, values, fieldId) => {
    await expect(save("copy", values)).rejects.toMatchObject({
      code: "unique_conflict",
      errors: [{ fieldId, message: expect.stringContaining("already belongs to another contact") }],
    });
  });

  it.each([
    ["a leading zero", "03111111111", "+92", "3111111111"],
    ["no country code", "03122222222", null, "3122222222"],
    ["the country code repeated", "923144444444", "+92", "3144444444"],
  ])(
    "given an older contact whose phone was stored with %s, should refuse the same number",
    async (_case, stored, countryCode, typed) => {
      await saveWithLegacyPhone(`legacy-${typed}`, stored, countryCode);
      await expect(save(`new-${typed}`, phone(typed, "+92"))).rejects.toMatchObject({
        code: "unique_conflict",
        errors: [{ fieldId: "number" }],
      });
    },
  );

  it("given the owner is saved again, should not clash with itself", async () => {
    await expect(save("owner", phone("+923001234567"))).resolves.toBeTruthy();
  });

  it("given another madrasa, should allow the same values there", async () => {
    await expect(
      save(
        "owner",
        { cnic: "3520212345671", ...phone("3001234567", "+92"), ...email("ali@example.com") },
        otherTenant,
      ),
    ).resolves.toBeTruthy();
  });
});
