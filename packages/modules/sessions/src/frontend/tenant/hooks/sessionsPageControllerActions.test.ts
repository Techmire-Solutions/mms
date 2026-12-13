import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TranslationFunction } from "@mms/fe-core/i18n";
import {
  createSessionBulkStatusHandler,
  createSessionDeleteHandler,
  createSessionSaveHandler,
  createSessionUpdateHandler,
} from "./sessionsPageControllerActions";

const notifyMock = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  archivedWithUndo: vi.fn(),
}));

vi.mock("@mms/fe-core/notify", () => ({ notify: notifyMock }));

const t = ((key: string, params?: Record<string, string | number>) =>
  params ? `${key}:${JSON.stringify(params)}` : key) as TranslationFunction;

const sessionTerm = "Academic Year";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("sessionsPageControllerActions toasts", () => {
  it("uses the tenant term in the created toast", async () => {
    const handler = createSessionSaveHandler({
      t,
      sessionTerm,
      editSession: null,
      detailSession: null,
      setDetailSession: vi.fn(),
      canOverrideLock: false,
      createSession: {
        mutateAsync: vi.fn(async () => ({ id: "s1", name: "Hifz" }) as never),
      },
      updateSession: { mutateAsync: vi.fn() },
    });

    await handler({ id: "s1", name: "Hifz" } as never);

    expect(notifyMock.success).toHaveBeenCalledWith(
      'sessions.toast.created:{"term":"Academic Year"}',
    );
  });

  it("uses the tenant term in the archived toast", async () => {
    const handler = createSessionDeleteHandler({
      t,
      sessionTerm,
      detailSession: null,
      setDetailSession: vi.fn(),
      deleteSession: { mutateAsync: vi.fn().mockResolvedValue(undefined) },
      restoreSession: { mutateAsync: vi.fn().mockResolvedValue(undefined) },
    });

    await handler("s1");

    expect(notifyMock.archivedWithUndo).toHaveBeenCalledWith(
      'sessions.toast.deleted:{"term":"Academic Year"}',
      expect.any(Function),
      expect.objectContaining({ duration: 8000 }),
    );
  });

  it("uses the tenant term in the bulk-status failure toast", async () => {
    const handler = createSessionBulkStatusHandler({
      t,
      sessionTerm,
      setSelectedIds: vi.fn(),
      bulkUpdateSessionStatus: {
        mutateAsync: vi.fn().mockRejectedValue(new Error("boom")),
      },
    });

    await expect(handler(["s1"], "open")).rejects.toThrow("boom");

    expect(notifyMock.error).toHaveBeenCalledWith(
      'sessions.toast.bulkStatusFailed:{"term":"Academic Year"}',
      expect.objectContaining({ description: "boom" }),
    );
  });

  it("keeps the generic save-failure toast placeholder-free", async () => {
    const handler = createSessionUpdateHandler({
      t,
      sessionTerm,
      setDetailSession: vi.fn(),
      canOverrideLock: false,
      updateSession: { mutateAsync: vi.fn().mockRejectedValue(new Error("boom")) },
    });

    await expect(handler({ id: "s1", name: "Hifz" } as never)).rejects.toThrow("boom");

    expect(notifyMock.error).toHaveBeenCalledWith(
      "sessions.toast.saveFailed",
      expect.objectContaining({ description: "boom" }),
    );
  });
});
