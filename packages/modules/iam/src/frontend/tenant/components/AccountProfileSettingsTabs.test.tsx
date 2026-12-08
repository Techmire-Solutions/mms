import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountProfileSettingsTabs } from "./AccountProfileSettingsTabs";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

vi.mock("./AccountProfileContactTab", () => ({
  AccountProfileContactTab: () => <div data-testid="contact-tab" />,
}));

vi.mock("./AccountProfileSecurityTab", () => ({
  AccountProfileSecurityTab: () => <div data-testid="security-tab" />,
}));

vi.mock("@mms/fe-core/components/ConfirmAlertDialog", () => ({
  ConfirmAlertDialog: ({
    open,
    onConfirm,
    onOpenChange,
  }: {
    open: boolean;
    onConfirm: () => void;
    onOpenChange: (open: boolean) => void;
  }) =>
    open ? (
      <div data-testid="discard-tab-dialog">
        <button data-testid="confirm-discard" type="button" onClick={onConfirm}>
          confirm
        </button>
        <button data-testid="cancel-discard" type="button" onClick={() => onOpenChange(false)}>
          cancel
        </button>
      </div>
    ) : null,
}));

function baseProps() {
  return {
    profile: {
      id: "u1",
      loginEmail: "owner@example.com",
      name: "Owner",
      role: "admin",
      workspaceSubdomain: "demo",
      contact: null,
    },
    loginVerified: true,
    name: "Owner",
    phone: "",
    contactEmail: "owner@example.com",
    isContactDirty: true,
    isSecurityDirty: false,
    savingContact: false,
    newLoginEmail: "",
    loginPassword: "",
    challengeId: null,
    verifyCode: "",
    devCode: null,
    loginEmailBusy: false,
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
    passwordBusy: false,
    showEmailForm: false,
    showPasswordForm: false,
    onNameChange: vi.fn(),
    onPhoneChange: vi.fn(),
    onContactEmailChange: vi.fn(),
    onDiscardContact: vi.fn(),
    onDiscardSecurity: vi.fn(),
    onSaveContact: vi.fn().mockResolvedValue(undefined),
    onNewLoginEmailChange: vi.fn(),
    onLoginPasswordChange: vi.fn(),
    onVerifyCodeChange: vi.fn(),
    onShowEmailForm: vi.fn(),
    onCancelLoginEmailRequest: vi.fn(),
    onCancelLoginEmailConfirm: vi.fn(),
    onRequestLoginEmail: vi.fn().mockResolvedValue(undefined),
    onConfirmLoginEmail: vi.fn().mockResolvedValue(undefined),
    onCurrentPasswordChange: vi.fn(),
    onNewPasswordChange: vi.fn(),
    onConfirmPasswordChange: vi.fn(),
    onShowPasswordForm: vi.fn(),
    onCancelPasswordChange: vi.fn(),
    onChangePassword: vi.fn().mockResolvedValue(undefined),
  };
}

describe("AccountProfileSettingsTabs", () => {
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

  it("opens discard confirm dialog on dirty tab switch and discards when confirmed", () => {
    const props = baseProps();
    act(() => {
      root.render(<AccountProfileSettingsTabs {...props} />);
    });

    expect(container.querySelector('[data-testid="contact-tab"]')).not.toBeNull();
    const securityTabBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("account.loginSection"),
    );
    act(() => {
      securityTabBtn?.click();
    });

    expect(container.querySelector('[data-testid="discard-tab-dialog"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="contact-tab"]')).not.toBeNull();

    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="confirm-discard"]')?.click();
    });

    expect(props.onDiscardContact).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="security-tab"]')).not.toBeNull();
  });
});
