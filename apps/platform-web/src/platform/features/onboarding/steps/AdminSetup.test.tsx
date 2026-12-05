import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OnboardingData } from "@/platform/features/onboarding/onboardingWizardTypes";
import { ONBOARDING_INITIAL_DATA } from "@/platform/features/onboarding/onboardingWizardTypes";
import AdminSetup from "@/platform/features/onboarding/steps/AdminSetup";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/platform/features/contacts/components/PlatformContactPicker", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/platform/features/contacts/components/PlatformContactPicker")
    >();
  return {
    ...actual,
    PlatformContactPicker: ({
      onSelect,
    }: {
      onSelect: (
        contact: {
          id: string;
          name: string;
          email: string;
          phone: string;
          gender: "male" | "female";
          kind: "workspace_admin";
          tags: [];
          createdAt: string;
          updatedAt: string;
        } | null,
      ) => void;
    }) => (
      <button
        type="button"
        data-testid="mock-pick-platform-contact"
        onClick={() =>
          onSelect({
            id: "pc-1",
            name: "Abdullah Al-Mansoor",
            email: "abdullah@madrasa.org",
            phone: "+923001234567",
            gender: "male",
            kind: "workspace_admin",
            tags: [],
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
          })
        }
      >
        Pick Contact
      </button>
    ),
  };
});

vi.mock("@/components/entry", () => ({
  AuthEmailField: (props: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
  }) => (
    <label htmlFor={props.id}>
      {props.label}
      <input id={props.id} value={props.value} onChange={(e) => props.onChange(e.target.value)} />
    </label>
  ),
  AuthPasswordField: (props: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    describedBy?: string;
  }) => (
    <label htmlFor={props.id}>
      {props.label}
      <input
        id={props.id}
        type="password"
        value={props.value}
        aria-describedby={props.describedBy}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </label>
  ),
}));

let container: HTMLDivElement | null = null;
let root: ReturnType<typeof createRoot> | null = null;

afterEach(() => {
  if (root) {
    act(() => root?.unmount());
    root = null;
  }
  if (container) {
    document.body.removeChild(container);
    container = null;
  }
});

function renderStep(data: OnboardingData, onChange: (updater: unknown) => void): HTMLDivElement {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(<AdminSetup data={data} onChange={onChange as never} />);
  });
  return container;
}

describe("AdminSetup (platform onboarding step)", () => {
  it("does not ask the platform operator to accept terms of service", () => {
    const el = renderStep({ ...ONBOARDING_INITIAL_DATA }, vi.fn());
    expect(el.querySelector("#terms")).toBeNull();
    expect(el.textContent).not.toContain("onboarding.agreeTerms");
  });

  it("hides old manual identity inputs when no platform contact is selected", () => {
    const el = renderStep({ ...ONBOARDING_INITIAL_DATA }, vi.fn());
    expect(el.querySelector("#firstName")).toBeNull();
    expect(el.querySelector("#lastName")).toBeNull();
    expect(el.querySelector("#email")).toBeNull();
    expect(el.querySelector("#adminPhone")).toBeNull();
    expect(el.querySelector("#gender")).toBeNull();
    expect(el.querySelector('[data-testid="selected-admin-contact-summary"]')).toBeNull();
  });

  it("renders a read-only summary card when a complete contact is selected and only prompts for missing fields", () => {
    const el = renderStep(
      {
        ...ONBOARDING_INITIAL_DATA,
        platformContactId: "pc-1",
        firstName: "Abdullah",
        lastName: "Al-Mansoor",
        email: "abdullah@madrasa.org",
        adminPhone: "+923001234567",
        adminGender: "male",
      },
      vi.fn(),
    );

    expect(el.querySelector('[data-testid="selected-admin-contact-summary"]')).not.toBeNull();
    expect(el.textContent).toContain("Abdullah Al-Mansoor");
    expect(el.textContent).toContain("abdullah@madrasa.org");
    expect(el.textContent).toContain("+923001234567");
    expect(el.querySelector("#email")).toBeNull();
    expect(el.querySelector("#gender")).toBeNull();
  });

  it("prompts for gender when the selected contact is missing gender", () => {
    const onChange = vi.fn();
    const el = renderStep(
      {
        ...ONBOARDING_INITIAL_DATA,
        platformContactId: "pc-1",
        firstName: "Abdullah",
        lastName: "Al-Mansoor",
        email: "abdullah@madrasa.org",
        adminGender: "",
      },
      onChange,
    );

    const gender = el.querySelector<HTMLSelectElement>("#gender");
    expect(gender).not.toBeNull();
    const values = Array.from(gender!.querySelectorAll("option")).map((o) => o.value);
    expect(values).toEqual(["", "male", "female"]);

    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
      setter?.call(gender, "female");
      gender!.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(onChange).toHaveBeenCalled();
    const updater = onChange.mock.calls[0]![0] as (prev: OnboardingData) => OnboardingData;
    expect(updater({ ...ONBOARDING_INITIAL_DATA }).adminGender).toBe("female");
  });

  it("defaults to the activation-email mode and hides the password inputs", () => {
    const el = renderStep({ ...ONBOARDING_INITIAL_DATA }, vi.fn());
    expect(el.querySelector("#admin-password")).toBeNull();
    expect(el.querySelector("#admin-password-confirm")).toBeNull();
    expect(el.textContent).toContain("onboarding.admin.passwordEmailNotice");
  });

  it("switches to temporary-password mode and collects password + confirmation", () => {
    const onChange = vi.fn();
    const el = renderStep({ ...ONBOARDING_INITIAL_DATA }, onChange);

    const temporaryButton = Array.from(el.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("onboarding.admin.passwordModeTemporary"),
    );
    expect(temporaryButton).toBeDefined();
    act(() => {
      temporaryButton!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const updater = onChange.mock.calls[0]![0] as (prev: OnboardingData) => OnboardingData;
    expect(updater({ ...ONBOARDING_INITIAL_DATA }).adminPasswordMode).toBe("temporary");
  });

  it("auto-fills super admin details when a platform contact is selected", () => {
    const onChange = vi.fn();
    const el = renderStep({ ...ONBOARDING_INITIAL_DATA }, onChange);

    const pickButton = el.querySelector<HTMLButtonElement>(
      '[data-testid="mock-pick-platform-contact"]',
    );
    expect(pickButton).not.toBeNull();
    act(() => {
      pickButton!.click();
    });

    expect(onChange).toHaveBeenCalledTimes(1);
    const updater = onChange.mock.calls[0]![0] as (prev: OnboardingData) => OnboardingData;
    const next = updater({ ...ONBOARDING_INITIAL_DATA });
    expect(next.platformContactId).toBe("pc-1");
    expect(next.firstName).toBe("Abdullah");
    expect(next.lastName).toBe("Al-Mansoor");
    expect(next.email).toBe("abdullah@madrasa.org");
    expect(next.adminPhone).toBe("+923001234567");
    expect(next.adminGender).toBe("male");
  });
});
