import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AttendanceRecord, AttendanceStatus } from "../lib/attendanceData";
import { AttendanceDetailDrawer } from "./AttendanceDetailDrawer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const statuses: AttendanceStatus[] = [
  {
    id: "present",
    label: "Present",
    short: "P",
    color: "emerald",
    bg: "bg-success/10",
    text: "text-success",
    border: "border-success/30",
    dot: "bg-success",
  },
];

const record: AttendanceRecord = {
  id: "rec-1",
  studentId: "std-1",
  studentName: "Bilal Ahmad",
  rollNo: "GR-001",
  classId: "cls-1",
  sessionId: "ses-1",
  sessionName: "Morning Session",
  date: "2025-01-01",
  status: "present",
  timeIn: "08:00",
  timeOut: "12:00",
  notes: "Arrived on time",
  markedBy: "Teacher A",
};

const classLabel = (classId: string): string => (classId === "cls-1" ? "Class 5" : classId);

describe("AttendanceDetailDrawer", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    document.body.innerHTML = "";
  });

  it("renders nothing when record is null", async () => {
    await act(async () => {
      root.render(
        <AttendanceDetailDrawer
          record={null}
          onClose={vi.fn()}
          classLabel={classLabel}
          statuses={statuses}
        />,
      );
    });

    expect(document.body.textContent).toBe("");
  });

  it("renders the record fields and an edit action for a live record", async () => {
    const onEdit = vi.fn();
    await act(async () => {
      root.render(
        <AttendanceDetailDrawer
          record={record}
          onClose={vi.fn()}
          classLabel={classLabel}
          statuses={statuses}
          canWrite
          onEdit={onEdit}
        />,
      );
    });

    const text = document.body.textContent ?? "";
    expect(text).toContain("Bilal Ahmad");
    expect(text).toContain("GR-001");
    expect(text).toContain("Class 5");
    expect(text).toContain("Morning Session");
    expect(text).toContain("Arrived on time");
    expect(text).toContain("Teacher A");

    const editBtn = document.body.querySelector('button[aria-label="common.edit"]');
    expect(editBtn).not.toBeNull();
    await act(async () => {
      editBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onEdit).toHaveBeenCalledWith(record);
  });

  it("shows the archive banner and restore action for a soft-deleted record", async () => {
    const onRestore = vi.fn();
    await act(async () => {
      root.render(
        <AttendanceDetailDrawer
          record={{
            ...record,
            deletedAt: "2025-02-01T00:00:00.000Z",
            deletionReason: "Duplicated",
          }}
          onClose={vi.fn()}
          classLabel={classLabel}
          statuses={statuses}
          canWrite
          canDelete
          onEdit={vi.fn()}
          onRestore={onRestore}
        />,
      );
    });

    const text = document.body.textContent ?? "";
    expect(text).toContain("Duplicated");
    expect(document.body.querySelector('button[aria-label="common.edit"]')).toBeNull();

    const restoreBtn = document.body.querySelector('button[aria-label="attendance.restoreRecord"]');
    expect(restoreBtn).not.toBeNull();
    await act(async () => {
      restoreBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onRestore).toHaveBeenCalledWith("rec-1");
  });

  it("hides edit and restore actions for a read-only viewer", async () => {
    await act(async () => {
      root.render(
        <AttendanceDetailDrawer
          record={record}
          onClose={vi.fn()}
          classLabel={classLabel}
          statuses={statuses}
        />,
      );
    });

    expect(document.body.querySelector('button[aria-label="common.edit"]')).toBeNull();
    expect(document.body.querySelector('button[aria-label="attendance.restoreRecord"]')).toBeNull();
  });
});
