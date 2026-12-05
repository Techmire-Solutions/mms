import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PlatformForcePasswordChange from "@/platform/features/auth/components/PlatformForcePasswordChange";
import { ROUTES } from "@/lib/config/routes";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockNavigate = vi.fn();
const mockMutateAsync = vi.fn();
const mockCheckPlatformAuth = vi.fn();
const mockPlatformLogout = vi.fn();

let mockMustChangePassword = true;
let mockIsAuthenticated = true;

vi.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  Navigate: ({ to }: { to: string }) => <div data-testid="navigate" data-to={to} />,
}));

vi.mock("@/platform/features/auth/components/PlatformAuthLayout", () => ({
  default: ({
    title,
    subtitle,
    children,
  }: {
    title: string;
    subtitle: string;
    children: React.ReactNode;
  }) => (
    <div data-testid="platform-auth-layout">
      <h1>{title}</h1>
      <p>{subtitle}</p>
      {children}
    </div>
  ),
}));

vi.mock("@/platform/features/auth/lib/PlatformAuthContext", () => ({
  usePlatformAuth: () => ({
    platformUser: mockIsAuthenticated
      ? {
          id: "p-1",
          email: "temp@platform.test",
          name: "Temp Operator",
          role: "admin",
          permissions: {
            workspaces: true,
            onboard: false,
            settings: false,
            admins: false,
            system: false,
            contacts: false,
            messaging: false,
          },
          mustChangePassword: mockMustChangePassword,
        }
      : null,
    isPlatformAuthenticated: mockIsAuthenticated,
    platformAuthChecked: true,
    isCheckingPlatformAuth: false,
    checkPlatformAuth: mockCheckPlatformAuth,
    platformLogout: mockPlatformLogout,
  }),
}));

vi.mock("@/platform/features/account/hooks/usePlatformProfile", () => ({
  useUpdatePlatformPassword: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/lib/notify", () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string>) => {
      if (key === "platform.setupPasswordTooShort") {
        return `Password must be at least ${params?.min ?? "10"} characters`;
      }
      const map: Record<string, string> = {
        "account.forcePasswordTitle": "Change your temporary password",
        "account.forcePasswordBody": "You must change your temporary password before continuing.",
        "platform.profileCurrentPassword": "Current Password",
        "platform.profileNewPassword": "New Password",
        "platform.profileConfirmPassword": "Confirm New Password",
        "platform.profileChangePassword": "Change Password",
        "platform.profilePasswordUpdated": "Password updated successfully",
        "platform.setupPasswordMismatch": "Passwords do not match",
        "platform.forgotPasswordMismatch": "Passwords do not match",
        "auth.passwordRequired": "Password is required",
        "entry.productName": "MMS",
        "common.loading": "Loading...",
        "platform.signOut": "Sign Out",
      };
      return map[key] ?? key;
    },
    dir: "ltr",
  }),
}));

function changeInput(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("PlatformForcePasswordChange", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMustChangePassword = true;
    mockIsAuthenticated = true;
  });

  it("renders password fields, validates mismatch and length, and navigates to dashboard on success", async () => {
    mockMutateAsync.mockResolvedValueOnce({ success: true });
    mockCheckPlatformAuth.mockResolvedValueOnce(undefined);

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<PlatformForcePasswordChange />);
    });

    expect(container.textContent).toContain("Change your temporary password");

    const form = container.querySelector("form") as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(container.textContent).toContain("Password is required");
    expect(mockMutateAsync).not.toHaveBeenCalled();

    const currentInput = container.querySelector(
      "#platform-force-current-password",
    ) as HTMLInputElement;
    const newInput = container.querySelector("#platform-force-new-password") as HTMLInputElement;
    const confirmInput = container.querySelector(
      "#platform-force-confirm-password",
    ) as HTMLInputElement;

    await act(async () => {
      changeInput(currentInput, "TempPassword123!");
      changeInput(newInput, "NewPassword456!");
      changeInput(confirmInput, "DifferentPass456!");
    });
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(container.textContent).toContain("Passwords do not match");
    expect(mockMutateAsync).not.toHaveBeenCalled();

    await act(async () => {
      changeInput(newInput, "Short1");
      changeInput(confirmInput, "Short1");
    });
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(container.textContent).toContain("Password must be at least 10 characters");
    expect(mockMutateAsync).not.toHaveBeenCalled();

    await act(async () => {
      changeInput(newInput, "ValidPermanentPass456!");
      changeInput(confirmInput, "ValidPermanentPass456!");
    });
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(mockMutateAsync).toHaveBeenCalledWith({
      currentPassword: "TempPassword123!",
      newPassword: "ValidPermanentPass456!",
    });
    expect(mockCheckPlatformAuth).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith(ROUTES.platformDashboard, { replace: true });

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("redirects directly to /platform/dashboard when mustChangePassword is false", async () => {
    mockMustChangePassword = false;
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<PlatformForcePasswordChange />);
    });

    const nav = container.querySelector('[data-testid="navigate"]') as HTMLElement;
    expect(nav.getAttribute("data-to")).toBe(ROUTES.platformDashboard);

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
