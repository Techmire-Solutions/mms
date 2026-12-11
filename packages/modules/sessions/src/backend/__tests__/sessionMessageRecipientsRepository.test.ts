import { beforeEach, describe, expect, it, vi } from "vitest";
import { listSessionMessageRecipients } from "../repository/db/sessionMessageRecipientsRepository.js";

/**
 * SQL-shape tests for the session audience recipients (the DB-integration suites cover the data).
 * The query is the tenancy + roster boundary, so the assertions pin the joins/filters an
 * accidental rewrite would drop (self-tenanted faculty, student soft-delete, seat-holding statuses,
 * date-bounded section staff).
 */

const execute = vi.fn();
const fakeTx = { execute };

vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),
  withTenantRead: vi.fn(async (_tenant: string, work: (tx: unknown) => Promise<unknown>) =>
    work(fakeTx),
  ),
}));

function renderSql(query: unknown): string {
  if (!query) return "";
  if (typeof query === "string") return query;
  if (query instanceof String) return String(query);
  if (typeof query === "object") {
    const named = (query as Record<symbol, unknown>)[Symbol.for("drizzle:Name")];
    if (typeof named === "string") return named;
    if (
      "queryChunks" in query &&
      Array.isArray((query as { queryChunks: unknown[] }).queryChunks)
    ) {
      return (query as { queryChunks: unknown[] }).queryChunks.map(renderSql).join("");
    }
    if ("value" in query) {
      const value = (query as { value?: unknown }).value;
      if (value !== undefined && value !== null) {
        if (typeof value === "object" && "queryChunks" in value) return renderSql(value);
        return String(value);
      }
    }
    if ("name" in query) return `"${String((query as { name?: unknown }).name)}"`;
    if ("table" in query) {
      const table = (query as { table?: Record<string | symbol, unknown> }).table;
      return table ? String(table[Symbol.for("drizzle:Name")] ?? table.name ?? "?") : "?";
    }
  }
  return String(query);
}

/** Rendered SQL, lower-cased so keyword casing is not part of the assertion. */
const executedSql = () => renderSql(execute.mock.calls.at(-1)?.[0]).toLowerCase();

describe("listSessionMessageRecipients", () => {
  beforeEach(() => {
    execute.mockReset();
    execute.mockResolvedValue({ rows: [] });
  });

  it("resolves active session faculty through their employment contact", async () => {
    const recipients = await listSessionMessageRecipients(
      "Demo",
      "sess-1",
      "faculty",
      "2026-06-15",
    );

    const query = executedSql();
    expect(query).toContain("session_faculty");
    expect(query).toContain("faculty_employments");
    expect(query).toContain("contacts");
    expect(query).toContain("contact_phones");
    expect(query).toContain("contact_emails");
    expect(query).toContain("sf.status = 'active'");
    expect(query).toContain("demo");
    expect(query).toContain("sess-1");
    expect(recipients).toEqual([]);
  });

  it("trims recipient fields and omits an empty email", async () => {
    execute.mockResolvedValue({
      rows: [
        { id: "c1", name: " Qari Usama ", phone: " +923001234567 ", email: " usama@example.com " },
        { id: "c2", name: " Ustadh Ali ", phone: " +923007654321 ", email: "" },
      ],
    });

    const recipients = await listSessionMessageRecipients(
      "demo",
      "sess-1",
      "faculty",
      "2026-06-15",
    );

    expect(recipients).toEqual([
      { id: "c1", name: "Qari Usama", phone: "+923001234567", email: "usama@example.com" },
      { id: "c2", name: "Ustadh Ali", phone: "+923007654321" },
    ]);
  });

  it("falls back to the contact id when a contact has no name", async () => {
    execute.mockResolvedValue({
      rows: [{ id: "c1", name: "  ", phone: "+92300", email: null }],
    });

    const [recipient] = await listSessionMessageRecipients(
      "demo",
      "sess-1",
      "students",
      "2026-06-15",
    );

    expect(recipient).toEqual({ id: "c1", name: "c1", phone: "+92300" });
  });

  it("resolves enrolled students through their contact and live seat-holding enrollments", async () => {
    await listSessionMessageRecipients("demo", "sess-1", "students", "2026-06-15");

    const query = executedSql();
    expect(query).toContain("from enrollments");
    expect(query).toContain("students");
    expect(query).toContain("s.contact_id");
    expect(query).toContain("deleted_at is null");
    // Seat-holding statuses are bound as NOT IN (...), never a bare `status <> 'cancelled'`.
    expect(query).toContain("status not in");
    expect(query).not.toContain("session_faculty");
  });

  it("resolves teachers from class, section staff and timetable assignments", async () => {
    await listSessionMessageRecipients("demo", "sess-1", "teachers", "2026-06-15");

    const query = executedSql();
    expect(query).toContain("with session_teachers");
    expect(query).toContain("session_classes");
    expect(query).toContain("section_staff_assignments");
    expect(query).toContain("session_class_timetable_periods");
    expect(query).toContain("session_class_timetable_period_staff");
    expect(query).toContain("end_on");
    expect(query).toContain("2026-06-15");
  });
});
