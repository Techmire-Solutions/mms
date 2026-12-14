import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@mms/fe-core/components/FormModal", () => ({
  FormModal: ({
    children,
    error,
    isDirty,
    onSave,
    onClose,
  }: {
    children: React.ReactNode;
    error?: string;
    isDirty?: boolean;
    onSave?: () => void | Promise<void>;
    onClose?: () => void;
  }) => (
    <div>
      <span data-testid="dirty">{String(Boolean(isDirty))}</span>
      {error ? <div role="alert">{error}</div> : null}
      {children}
      <button type="button" data-testid="save" onClick={() => void onSave?.()}>
        Save
      </button>
      <button type="button" data-testid="close" onClick={onClose}>
        Close
      </button>
    </div>
  ),
}));

import { ContactFormModal } from "./ContactFormModal";

function setInputValue(element: HTMLInputElement | null, value: string): void {
  if (!element) throw new Error("input not found");
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("ContactFormModal", () => {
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
    document.body.innerHTML = "";
  });

  it("starts pristine and becomes dirty only after an edit", async () => {
    await act(async () => {
      root.render(
        <ContactFormModal
          initial={null}
          saving={false}
          onClose={vi.fn()}
          onSave={vi.fn().mockResolvedValue(undefined)}
        />,
      );
    });

    expect(container.querySelector('[data-testid="dirty"]')?.textContent).toBe("false");
    await act(async () => {
      setInputValue(container.querySelector<HTMLInputElement>("#c-name"), "Amina");
    });
    expect(container.querySelector('[data-testid="dirty"]')?.textContent).toBe("true");
  });

  it("shows a banner and stays open when the save rejects", async () => {
    const onClose = vi.fn();
    const onSave = vi.fn().mockRejectedValue(new Error("boom"));
    await act(async () => {
      root.render(
        <ContactFormModal initial={null} saving={false} onClose={onClose} onSave={onSave} />,
      );
    });

    await act(async () => {
      setInputValue(container.querySelector<HTMLInputElement>("#c-name"), "Amina");
      container.querySelector<HTMLButtonElement>('[data-testid="save"]')?.click();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("platform.loadFailed");
    expect(onClose).not.toHaveBeenCalled();
  });
});
