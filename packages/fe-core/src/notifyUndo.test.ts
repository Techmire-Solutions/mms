import { describe, expect, it, vi } from "vitest";
import React from "react";
import { notify, NOTIFY_DURATION } from "./notify";

const mockToast = vi.fn();
vi.mock("@mms/ui", () => ({
  toast: (options: unknown) => mockToast(options),
  ToastAction: (props: Record<string, unknown>) => React.createElement("button", props),
}));

describe("notify.archivedWithUndo (§7.8 Optimistic Soft-Delete)", () => {
  it("dispatches toast with 8000ms duration, default variant, and Undo action", async () => {
    mockToast.mockReset();
    const onUndo = vi.fn().mockResolvedValue(undefined);

    notify.archivedWithUndo("Record archived", onUndo, {
      undoLabel: "Undo",
      description: "Item was moved to trash",
    });

    expect(mockToast).toHaveBeenCalledTimes(1);
    const toastArgs = mockToast.mock.calls[0][0] as {
      title: string;
      description?: string;
      variant: string;
      duration: number;
      action: { label: string; onClick: () => void };
    };

    expect(toastArgs.title).toBe("Record archived");
    expect(toastArgs.description).toBe("Item was moved to trash");
    expect(toastArgs.variant).toBe("default");
    expect(toastArgs.duration).toBe(NOTIFY_DURATION.long);
    expect(toastArgs.action).toBeDefined();

    // sonner renders the label/onClick action as a real button.
    expect(toastArgs.action.label).toBe("Undo");

    toastArgs.action.onClick();
    expect(onUndo).toHaveBeenCalledTimes(1);

    // Enter/Space activation is native: sonner renders the action as a <button>
    // (covered end to end in softDeleteUx.test.tsx).
  });
});
