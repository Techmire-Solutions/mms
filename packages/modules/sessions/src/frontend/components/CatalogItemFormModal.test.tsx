import React, { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot, type Root } from "react-dom/client";
import { CatalogItemFormModal } from "./CatalogItemFormModal";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/components/FormModal", () => ({
  FormModal: ({
    title,
    error,
    onSave,
    saveLabel,
    children,
  }: {
    title: React.ReactNode;
    error?: string;
    onSave?: () => void;
    saveLabel?: string;
    children: React.ReactNode;
  }) => (
    <div>
      <h2>{title}</h2>
      {error ? <div role="alert">{error}</div> : null}
      {children}
      <button data-testid="catalog-save" type="button" onClick={onSave}>
        {saveLabel}
      </button>
    </div>
  ),
}));

describe("CatalogItemFormModal", () => {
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
  });

  it("submits an empty name to show the required error instead of disabling Save", async () => {
    const onSave = vi.fn().mockResolvedValue(true);

    await act(async () => {
      root.render(
        <CatalogItemFormModal
          open
          kind="categories"
          entry={null}
          existing={[]}
          isPending={false}
          onClose={vi.fn()}
          onSave={onSave}
        />,
      );
    });

    const save = container.querySelector("[data-testid='catalog-save']") as HTMLButtonElement;
    await act(async () => {
      save.click();
    });

    expect(onSave).not.toHaveBeenCalled();
    const nameInput = container.querySelector("#catalog-form-name") as HTMLInputElement;
    expect(nameInput.getAttribute("aria-invalid")).toBe("true");
    expect(container.textContent).toContain("common.fieldRequired");
  });
});
