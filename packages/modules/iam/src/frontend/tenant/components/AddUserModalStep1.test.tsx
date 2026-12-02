import React, { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Contact } from "@mms/contracts";
import { Step1 } from "./AddUserModalStep1";
import type { AddUserFormState } from "../lib/addUserModalTypes";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("../host/ContactPicker", () => ({
  default: ({
    onChange,
  }: {
    onChange: (contactId: string | null, contact?: Contact | null) => void;
  }) => (
    <button
      type="button"
      data-testid="pick-contact-without-email"
      onClick={() =>
        onChange("c-1", {
          id: "c-1",
          firstName: "Muhammad",
          lastName: "Kashan",
          name: "Muhammad Kashan",
          emails: [],
          phones: [],
        } as Contact)
      }
    >
      Pick Contact
    </button>
  ),
}));

function Harness({ onEmailObserved }: { onEmailObserved: (email: string) => void }) {
  const [form, setForm] = useState<AddUserFormState>({
    contactId: null,
    name: "",
    email: "",
    phone: "",
    role: "",
    status: "active",
    temporaryRole: false,
    roleExpiry: "",
    setupMethod: "password",
    password: "",
    forceReset: false,
    twoFactorEnabled: false,
  });
  onEmailObserved(form.email);
  return <Step1 form={form} setForm={setForm} errors={{}} />;
}

describe("AddUserModalStep1", () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it("keeps the email/username input mounted across multiple keystrokes when the selected contact has no email", async () => {
    let observedEmail = "";
    const root = createRoot(container);

    await act(async () => {
      root.render(<Harness onEmailObserved={(val) => (observedEmail = val)} />);
    });

    const pickBtn = container.querySelector(
      '[data-testid="pick-contact-without-email"]',
    ) as HTMLButtonElement;
    await act(async () => {
      pickBtn.click();
    });

    const input = container.querySelector("#add-user-email") as HTMLInputElement;
    expect(input.tagName).toBe("INPUT");

    const nativeValueSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    )?.set;

    await act(async () => {
      nativeValueSetter?.call(input, "k");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const inputAfterFirstChar = container.querySelector("#add-user-email") as HTMLInputElement;
    expect(inputAfterFirstChar.tagName).toBe("INPUT");

    await act(async () => {
      nativeValueSetter?.call(inputAfterFirstChar, "kashan@demo.org");
      inputAfterFirstChar.dispatchEvent(new Event("input", { bubbles: true }));
    });

    expect(observedEmail).toBe("kashan@demo.org");
    await act(async () => root.unmount());
  });
});
