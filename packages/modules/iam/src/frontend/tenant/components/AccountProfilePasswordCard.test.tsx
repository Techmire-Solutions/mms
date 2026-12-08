import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountProfilePasswordCard } from "./AccountProfilePasswordCard";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

describe("AccountProfilePasswordCard", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("marks confirm password aria-invalid and renders mismatch message on blur", () => {
    act(() => {
      root.render(
        <AccountProfilePasswordCard
          currentPassword="OldPassword1!"
          newPassword="Password1!"
          confirmPassword="Different1!"
          passwordBusy={false}
          passwordErrors={{ currentPassword: "account.wrongCurrentPassword" }}
          showPasswordForm
          onCurrentPasswordChange={vi.fn()}
          onNewPasswordChange={vi.fn()}
          onConfirmPasswordChange={vi.fn()}
          onShowPasswordForm={vi.fn()}
          onCancelPasswordChange={vi.fn()}
          onChangePassword={vi.fn().mockResolvedValue(undefined)}
        />,
      );
    });

    const currentInput = container.querySelector<HTMLInputElement>('input[name="currentPassword"]');
    const confirmInput = container.querySelector<HTMLInputElement>('input[name="confirmPassword"]');
    expect(currentInput?.getAttribute("aria-invalid")).toBe("true");
    expect(container.textContent).toContain("account.wrongCurrentPassword");

    act(() => {
      confirmInput?.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
    });
    expect(confirmInput?.getAttribute("aria-invalid")).toBe("true");
    expect(container.textContent).toContain("account.passwordMismatch");
  });
});
