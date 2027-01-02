import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Enrollment } from "../lib/enrollmentData";
import { notify } from "@mms/fe-core/notify";
import { useEnrollmentsPageActions } from "./useEnrollmentsPageActions";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
  createEnrollment: { mutateAsync: vi.fn() },
  updateEnrollment: { mutate: vi.fn() },
  deleteEnrollment: { mutate: vi.fn() },
  restoreEnrollment: { mutate: vi.fn() },
  bulkDeleteEnrollments: { mutate: vi.fn() },
  bulkRestoreEnrollments: { mutate: vi.fn() },
  updateStudent: { mutate: vi.fn() },
  withdraw: vi.fn().mockResolvedValue(true),
  bulkEnd: vi.fn().mockResolvedValue({ succeeded: 0, failed: 0, failures: [] }),
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string>) => (params ? `${key}:${params.status}` : key),
  }),
}));

vi.mock("../host/useViewerRole", () => ({
  useEnrollmentViewerRole: () => "Admin",
}));

vi.mock("./useEnrollmentsApi", () => ({
  useEnrollmentMutations: () => mocks,
}));

vi.mock("./useEnrollmentOperations", () => ({
  useEnrollmentOperations: () => ({ withdraw: mocks.withdraw, bulkEnd: mocks.bulkEnd }),
}));

vi.mock("../host/studentsCollection", () => ({
  useStudentMutations: () => ({ updateStudent: mocks.updateStudent }),
}));

vi.mock("@mms/fe-core/api/tsRest", () => ({
  apiContract: { students: { resolve: vi.fn() } },
}));

vi.mock("@mms/fe-core/notify", () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

function renderTestHook<T>(hook: () => T) {
  const result = { current: null as T | null };
  const container = document.createElement("div");
  const root = createRoot(container);

  function TestComponent() {
    result.current = hook();
    return null;
  }

  act(() => root.render(<TestComponent />));
  return {
    result,
    unmount: () => act(() => root.unmount()),
  };
}

const enrollment = {
  id: "enr-1",
  studentId: "std-1",
  studentName: "Ali Hassan",
  sessionId: "ses-1",
  sessionName: "Spring 2026",
  classId: "cls-1",
  className: "Hifz Class A",
  enrolledDate: "2026-09-02",
  baseFee: 100,
  discountType: "none",
  discountLabel: "",
  discountPct: 0,
  discountAmt: 0,
  finalFee: 100,
  status: "confirmed",
  paymentStatus: "pending",
  notes: "",
  timeline: [],
} satisfies Enrollment;

describe("useEnrollmentsPageActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the server's reason when a new enrollment is refused", async () => {
    // ts-rest rejects with the plain response envelope, not with an Error.
    const refusal = {
      status: 422,
      body: {
        type: "ineligible",
        message: "enrollments.errors.ineligible",
        details: { reasons: ["age_above"] },
      },
    };
    mocks.createEnrollment.mutateAsync.mockRejectedValueOnce(refusal);
    const { result, unmount } = renderTestHook(() =>
      useEnrollmentsPageActions({
        enrollments: [],
        viewing: null,
        onViewingChange: vi.fn(),
        onActiveSubTabChange: vi.fn(),
      }),
    );
    await expect(result.current?.handleComplete(enrollment as never)).rejects.toBe(refusal);
    expect(notify.error).toHaveBeenCalledWith("enrollments.toast.saveFailed", {
      description: "enrollments.errors.reason.age_above",
    });
    unmount();
  });

  it("persists a payment status change and refreshes the open detail", () => {
    const onViewingChange = vi.fn();
    const { result, unmount } = renderTestHook(() =>
      useEnrollmentsPageActions({
        enrollments: [enrollment],
        viewing: enrollment,
        onViewingChange,
        onActiveSubTabChange: vi.fn(),
      }),
    );

    act(() => result.current?.handlePaymentStatusChange("enr-1", "paid"));

    expect(mocks.updateEnrollment.mutate).toHaveBeenCalledTimes(1);
    const [input, options] = mocks.updateEnrollment.mutate.mock.calls[0] as [
      { id: string; enrollment: Enrollment },
      { onSuccess: () => void },
    ];
    expect(input.id).toBe("enr-1");
    expect(input.enrollment.paymentStatus).toBe("paid");
    // Partial patch: the list projection's empty `notes` must never travel back and erase it.
    expect(input.enrollment).not.toHaveProperty("notes");
    expect(input.enrollment.timeline?.[0]).toMatchObject({
      event: "enrollments.timeline.paymentStatusChange:paid",
      by: "Admin",
    });

    act(() => options.onSuccess());
    expect(onViewingChange).toHaveBeenCalledWith(
      expect.objectContaining({ id: "enr-1", paymentStatus: "paid" }),
    );
    expect(notify.success).toHaveBeenCalledWith("enrollments.toast.updated");

    unmount();
  });

  it("cancels through the side-effecting operation instead of a raw status write", async () => {
    const { result, unmount } = renderTestHook(() =>
      useEnrollmentsPageActions({
        enrollments: [enrollment],
        viewing: enrollment,
        onViewingChange: vi.fn(),
        onActiveSubTabChange: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current?.handleCancel("enr-1");
    });

    expect(mocks.withdraw).toHaveBeenCalledWith("enr-1", {
      reason: "enrollments.timeline.cancelled",
      endAs: "cancelled",
    });
    expect(mocks.updateEnrollment.mutate).not.toHaveBeenCalled();

    unmount();
  });
});
