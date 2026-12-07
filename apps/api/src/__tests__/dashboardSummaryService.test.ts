import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getRequestTenant: vi.fn(),
  withTenant: vi.fn(),
  students: vi.fn(),
  faculty: vi.fn(),
  contacts: vi.fn(),
  sessions: vi.fn(),
  attendance: vi.fn(),
  finance: vi.fn(),
  hasanat: vi.fn(),
  questionBank: vi.fn(),
  accounting: vi.fn(),
  tasks: vi.fn(),
  workspaceTodayIso: vi.fn(),
}));

vi.mock("../lib/tenantContext.js", () => ({
  getRequestTenant: mocks.getRequestTenant,
}));
vi.mock("@mms/be-core/datetime", () => ({
  workspaceTodayIso: mocks.workspaceTodayIso,
}));
vi.mock("@mms/db/context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/db/context")>()),

  withTenant: mocks.withTenant,
}));
vi.mock("@mms/mod-students/backend/use-cases", () => ({
  studentUseCases: { loadStudentsCommandMetrics: mocks.students },
}));
vi.mock("@mms/mod-faculty/backend/use-cases", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/mod-faculty/backend/use-cases")>()),
  facultyUseCases: {
    loadFacultyCommandMetrics: mocks.faculty,
  },
}));
vi.mock("@mms/mod-tasks/backend/use-cases", () => ({
  tasksUseCases: { getTaskMetrics: (...args: unknown[]) => mocks.tasks(...args) },
}));
vi.mock("@mms/mod-contacts/backend/use-cases", () => ({
  contactUseCases: { loadContactsCommandMetrics: mocks.contacts },
}));
vi.mock("@mms/mod-sessions/backend/services", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@mms/mod-sessions/backend/services")>()),
  loadSessionsCommandMetrics: mocks.sessions,
}));
vi.mock("@mms/mod-attendance/backend/repository", () => ({
  aggregateAttendanceCommandMetrics: mocks.attendance,
}));
vi.mock("@mms/mod-billing/backend/services", () => ({
  loadFinanceCommandMetrics: mocks.finance,
}));
vi.mock("@mms/mod-hasanat/backend/services", () => ({
  loadHasanatCommandMetrics: mocks.hasanat,
}));
vi.mock("@mms/mod-question-bank/backend/services", () => ({
  loadQuestionBankCommandMetrics: mocks.questionBank,
}));
vi.mock("@mms/mod-accounting/backend/services", () => ({
  loadAccountingCommandMetrics: mocks.accounting,
}));
vi.mock("../tasks/use-cases/tasksUseCases.js", () => ({
  tasksUseCases: {
    getTaskMetrics: mocks.tasks,
  },
}));

import { loadDashboardSummary } from "../services/dashboardSummaryService.js";
import { clearInMemoryRedisFallback } from "../lib/redis.js";

describe("loadDashboardSummary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearInMemoryRedisFallback();
    mocks.getRequestTenant.mockReturnValue(" DarulQuran ");
    mocks.withTenant.mockImplementation(async (_tenant: string, action: () => Promise<unknown>) =>
      action(),
    );
    mocks.students.mockResolvedValue({ total: 1441 });
    mocks.faculty.mockResolvedValue({ total: 60 });
    mocks.contacts.mockResolvedValue({ total: 1543 });
    mocks.sessions.mockResolvedValue({ total: 8 });
    mocks.attendance.mockResolvedValue({ selectedDatePresentRate: 95 });
    mocks.finance.mockResolvedValue({ paid: 10 });
    mocks.hasanat.mockResolvedValue({ totalPoints: 100 });
    mocks.questionBank.mockResolvedValue({ questions: 20 });
    mocks.accounting.mockResolvedValue({ revenue: 500 });
    mocks.tasks.mockResolvedValue({ total: 15, todo: 5, inProgress: 4, overdue: 1 });
  });

  it("returns one complete tenant snapshot", async () => {
    const summary = await loadDashboardSummary("2026-08-31");

    expect(summary.students).toEqual({ total: 1441 });
    expect(summary.faculty).toEqual({ total: 60 });
    expect(summary.contacts).toEqual({ total: 1543 });
    expect(summary.tasks).toEqual({ total: 15, todo: 5, inProgress: 4, overdue: 1 });
    expect(mocks.attendance).toHaveBeenCalledWith("darulquran", {
      selectedDate: "2026-08-31",
    });
    expect(mocks.withTenant).toHaveBeenCalledWith("darulquran", expect.any(Function), {
      readOnly: true,
      statementTimeoutMs: 10000,
    });
  });

  it("runs independent sections in bounded parallel transactions", async () => {
    let active = 0;
    let maxActive = 0;
    const tracked =
      (value: Record<string, unknown>) => async (): Promise<Record<string, unknown>> => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active -= 1;
        return value;
      };
    for (const key of [
      "students",
      "faculty",
      "contacts",
      "sessions",
      "attendance",
      "finance",
      "hasanat",
      "questionBank",
      "accounting",
      "tasks",
    ] as const) {
      mocks[key].mockImplementation(tracked({ [key]: true }));
    }

    await loadDashboardSummary("2026-08-31");

    // Three sections per chunk: never one-at-a-time, never an unbounded fan-out.
    expect(maxActive).toBe(3);
  });

  it("rejects the snapshot if any metric fails instead of returning partial zeros", async () => {
    mocks.contacts.mockRejectedValueOnce(new Error("contacts query failed"));

    await expect(loadDashboardSummary("2026-08-31")).rejects.toThrow("contacts query failed");
  });

  it("serves a repeat load of the same tenant+date from cache", async () => {
    await loadDashboardSummary("2026-08-31");
    expect(mocks.students).toHaveBeenCalledTimes(1);

    const second = await loadDashboardSummary("2026-08-31");
    expect(second.students).toEqual({ total: 1441 });
    expect(mocks.students).toHaveBeenCalledTimes(1);
    expect(mocks.attendance).toHaveBeenCalledTimes(1);
  });

  it("recomputes for a different calendar date (separate cache entry)", async () => {
    await loadDashboardSummary("2026-08-31");
    await loadDashboardSummary("2026-09-01");

    expect(mocks.students).toHaveBeenCalledTimes(2);
    expect(mocks.attendance).toHaveBeenLastCalledWith("darulquran", {
      selectedDate: "2026-09-01",
    });
  });

  it("coalesces concurrent cold loads into a single aggregation", async () => {
    const [first, second] = await Promise.all([
      loadDashboardSummary("2026-08-31"),
      loadDashboardSummary("2026-08-31"),
    ]);

    expect(first).toEqual(second);
    expect(mocks.students).toHaveBeenCalledTimes(1);
    expect(mocks.tasks).toHaveBeenCalledTimes(1);
  });

  it("shares section work between concurrent full and subset reads", async () => {
    let releaseStudents!: () => void;
    const studentsGate = new Promise<void>((resolve) => {
      releaseStudents = resolve;
    });
    mocks.students.mockImplementation(async () => {
      await studentsGate;
      return { total: 1 };
    });

    // Start the subset first: it begins the gated students section, then the full
    // read joins that in-flight section instead of launching its own.
    const subset = loadDashboardSummary("2026-01-02", ["students"]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const full = loadDashboardSummary("2026-01-02");
    releaseStudents();
    const [fullSummary, subsetSummary] = await Promise.all([full, subset]);

    expect(fullSummary.students).toEqual({ total: 1 });
    expect(subsetSummary.students).toEqual({ total: 1 });
    expect(mocks.students).toHaveBeenCalledTimes(1);
  });

  it("does not cache a failed aggregation", async () => {
    mocks.contacts.mockRejectedValueOnce(new Error("contacts query failed"));
    await expect(loadDashboardSummary("2026-08-31")).rejects.toThrow("contacts query failed");

    const retried = await loadDashboardSummary("2026-08-31");
    expect(retried.contacts).toEqual({ total: 1543 });
    expect(mocks.contacts).toHaveBeenCalledTimes(2);
  });

  it("computes only the sections a restricted reader may see", async () => {
    const summary = await loadDashboardSummary("2026-08-31", ["attendance"]);

    expect(summary).toEqual({ attendance: { selectedDatePresentRate: 95 } });
    expect(mocks.attendance).toHaveBeenCalledTimes(1);
    expect(mocks.students).not.toHaveBeenCalled();
    expect(mocks.finance).not.toHaveBeenCalled();
    expect(mocks.accounting).not.toHaveBeenCalled();
    expect(mocks.tasks).not.toHaveBeenCalled();
  });

  it("keeps restricted and full reads in separate cache entries", async () => {
    await loadDashboardSummary("2026-08-31", ["attendance"]);
    expect(mocks.students).not.toHaveBeenCalled();

    const full = await loadDashboardSummary("2026-08-31");
    expect(full.students).toEqual({ total: 1441 });
    expect(mocks.students).toHaveBeenCalledTimes(1);
  });

  it("shares one cache entry between an omitted date and the workspace today", async () => {
    mocks.workspaceTodayIso.mockResolvedValue("2026-11-29");

    const noDate = await loadDashboardSummary(undefined, ["attendance"]);
    expect(noDate.attendance).toEqual({ selectedDatePresentRate: 95 });
    expect(mocks.workspaceTodayIso).toHaveBeenCalledWith("darulquran");
    expect(mocks.attendance).toHaveBeenCalledTimes(1);

    // An explicit-today request hits the same normalized key (no recompute).
    const explicit = await loadDashboardSummary("2026-11-29", ["attendance"]);
    expect(explicit.attendance).toEqual({ selectedDatePresentRate: 95 });
    expect(mocks.attendance).toHaveBeenCalledTimes(1);
  });
});
