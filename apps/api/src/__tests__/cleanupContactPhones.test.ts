import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

const { statements, rowsFor, closeDatabase } = vi.hoisted(() => ({
  statements: [] as string[],
  rowsFor: { phones: [] as unknown[], shared: [] as unknown[] },
  closeDatabase: vi.fn(async () => undefined),
}));

vi.mock("../config/loadEnv.js", () => ({ loadBackendEnv: vi.fn() }));
vi.mock("@mms/db/client", () => ({ closeDatabase, initializeDatabaseConnection: vi.fn() }));
vi.mock("@mms/db/context", () => ({
  withGlobalTenant: async (run: (tx: unknown) => Promise<unknown>) =>
    run({
      execute: async (query: SQL) => {
        const text = new PgDialect().sqlToQuery(query).sql;
        statements.push(text);
        return { rows: text.includes("shared_phones") ? rowsFor.shared : rowsFor.phones };
      },
    }),
}));

/** One contact holding the same number twice: as typed locally and with its country code. */
const doubledPhone = ["03001234567", "3001234567"].map((number, index) => ({
  workspace_subdomain: "green-island",
  contact_id: "c-1",
  id: `phone-${index + 1}`,
  label: "Mobile",
  number,
  countryCode: "+92",
  isPrimary: index === 0,
  whatsappStatus: null,
}));

async function runScript(...flags: string[]): Promise<string> {
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  process.argv = ["node", "cleanup-contact-phones", ...flags];
  closeDatabase.mockClear();
  await import("../scripts/cleanup-contact-phones.js");
  await vi.waitFor(() => expect(closeDatabase).toHaveBeenCalled());
  return log.mock.calls.flat().join("\n");
}

const writes = () => statements.filter((text) => /^\s*(DELETE|UPDATE)/.test(text));
const originalArgv = process.argv;

beforeEach(() => {
  vi.resetModules();
  statements.length = 0;
  rowsFor.phones = doubledPhone;
  rowsFor.shared = [
    { workspace_subdomain: "green-island", shared_phones: 2, shared_emails: 1, shared_cnics: 0 },
  ];
});

afterEach(() => {
  process.argv = originalArgv;
  vi.unstubAllEnvs();
});

describe("cleanup-contact-phones", () => {
  it("given the production audit, should report counts without naming a workspace or writing", async () => {
    vi.stubEnv("DRY_RUN", "1");
    vi.stubEnv("AUDIT_REDACT_SAMPLES", "1");

    const output = await runScript("--apply");

    expect(output).toContain("held by more than one contact: 2 phone(s), 1 email(s), 0 CNIC(s)");
    expect(output).toContain("dry run: 1 contact(s) would be repaired");
    expect(output).not.toContain("green-island");
    expect(writes()).toEqual([]);
  });

  it("given nothing repeated, should say so", async () => {
    rowsFor.phones = [];
    rowsFor.shared = [];

    const output = await runScript();

    expect(output).toContain("0 workspace(s) have a phone, email or CNIC held by more than one");
  });

  it("given --apply, should delete only the copy inside one contact", async () => {
    vi.stubEnv("DRY_RUN", "");

    const output = await runScript("--apply");

    expect(output).toContain("deleted 1 duplicate phone row(s); 0 contact(s) skipped");
    expect(writes().filter((text) => text.includes("DELETE"))).toHaveLength(1);
  });
});
