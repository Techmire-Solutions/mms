import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

const { statements, rowsFor, closeDatabase } = vi.hoisted(() => ({
  statements: [] as string[],
  rowsFor: {
    phones: [] as unknown[],
    workspaces: [] as unknown[],
    shared: {} as Record<string, unknown>,
  },
  closeDatabase: vi.fn(async () => undefined),
}));

vi.mock("../config/loadEnv.js", () => ({ loadBackendEnv: vi.fn() }));
vi.mock("@mms/db/client", () => ({ closeDatabase, initializeDatabaseConnection: vi.fn() }));
vi.mock("@mms/db/context", () => {
  /** Mirrors production row-level security: `contacts` is readable only inside one workspace. */
  const transaction = (workspace: string | null) => ({
    execute: async (query: SQL) => {
      const text = new PgDialect().sqlToQuery(query).sql;
      statements.push(text);
      if (text.includes("FROM workspaces")) return { rows: rowsFor.workspaces };
      if (!text.includes("FROM contacts")) return { rows: rowsFor.phones };
      const counts = workspace ? rowsFor.shared[workspace] : undefined;
      return { rows: counts ? [{ workspace_subdomain: workspace, ...counts }] : [] };
    },
  });
  type Run = (tx: ReturnType<typeof transaction>) => Promise<unknown>;
  return {
    withGlobalTenant: async (run: Run) => run(transaction(null)),
    withTenantRead: async (workspace: string, run: Run) => run(transaction(workspace)),
  };
});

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
  rowsFor.workspaces = [{ subdomain: "green-island" }, { subdomain: "other" }];
  rowsFor.shared = {
    "green-island": { active_contacts: 40, shared_phones: 2, shared_emails: 1, shared_cnics: 0 },
    other: { active_contacts: 2, shared_phones: 0, shared_emails: 0, shared_cnics: 0 },
  };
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
    expect(output).toContain("1 workspace(s) have a phone, email or CNIC held by more than one");
    expect(output).toContain("checked 42 active contact(s) in 2 workspace(s)");
    expect(output).toContain("dry run: 1 contact(s) would be repaired");
    expect(output).not.toContain("green-island");
    expect(writes()).toEqual([]);
  });

  it("given nothing repeated, should say so", async () => {
    rowsFor.phones = [];
    rowsFor.workspaces = [{ subdomain: "other" }];

    const output = await runScript();

    expect(output).toContain("0 workspace(s) have a phone, email or CNIC held by more than one");
    expect(output).toContain("checked 2 active contact(s) in 1 workspace(s)");
  });

  it("given --apply, should delete only the copy inside one contact", async () => {
    vi.stubEnv("DRY_RUN", "");

    const output = await runScript("--apply");

    expect(output).toContain("deleted 1 duplicate phone row(s); 0 contact(s) skipped");
    expect(writes().filter((text) => text.includes("DELETE"))).toHaveLength(1);
  });
});
