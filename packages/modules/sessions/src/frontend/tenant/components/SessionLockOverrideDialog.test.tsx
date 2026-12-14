import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@mms/fe-core/api/errors";
import {
  respondSessionLockOverride,
  withSessionLockOverride,
} from "../hooks/sessionLockOverridePrompt";
import { SessionLockOverrideDialog } from "./SessionLockOverrideDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

function findSave(): HTMLButtonElement {
  const button = [...document.querySelectorAll("button")].find(
    (candidate) => candidate.textContent?.trim() === "sessions.lock.override",
  );
  if (!button) throw new Error("override save button not found");
  return button as HTMLButtonElement;
}

function setTextarea(value: string) {
  const textarea = document.querySelector("#session-lock-reason") as HTMLTextAreaElement | null;
  if (!textarea) throw new Error("reason textarea missing");
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
      textarea,
      value,
    );
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("SessionLockOverrideDialog", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<SessionLockOverrideDialog />);
    });
  });

  afterEach(async () => {
    respondSessionLockOverride(null);
    await act(async () => root.unmount());
    container.remove();
  });

  it("requires a reason before retrying the locked save", async () => {
    const onSave = vi
      .fn()
      .mockRejectedValueOnce(
        new ApiError(409, "Start date is locked", "session_locked", undefined, ["startDate"]),
      )
      .mockResolvedValueOnce("saved");

    let result: Promise<string> | undefined;
    await act(async () => {
      result = withSessionLockOverride(true, onSave);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await act(async () => findSave().click());
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain("common.formPleaseFixErrors");

    setTextarea("Start date already approved");
    await act(async () => {
      findSave().click();
      await result;
    });

    expect(onSave).toHaveBeenCalledTimes(2);
    await expect(result).resolves.toBe("saved");
  });
});
