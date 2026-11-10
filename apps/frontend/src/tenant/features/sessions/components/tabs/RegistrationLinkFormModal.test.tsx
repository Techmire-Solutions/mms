import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RegistrationLinkWrite, Session } from "@mms/shared";
import { RegistrationLinkFormModal } from "./RegistrationLinkFormModal";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const captured: { isDirty?: boolean; onSave?: () => void; error?: string } = {};

vi.mock("@/hooks/useTranslation", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/useAcademicTerms", () => ({
  useAcademicTerms: () => ({ class: { singular: "Class", plural: "Classes" } }),
}));
vi.mock("@/tenant/hooks/useGlobalSettings", () => ({
  useGlobalSettings: () => ({ timezone: "Asia/Karachi" }),
}));
vi.mock("@/components/app/DatePicker", () => ({
  DatePicker: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <input
      data-testid="datepicker"
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));
vi.mock("@/components/app/FormModal", () => ({
  FormModal: (props: {
    isDirty?: boolean;
    error?: string;
    onSave?: () => void;
    children: React.ReactNode;
  }) => {
    captured.isDirty = props.isDirty;
    captured.error = props.error;
    captured.onSave = props.onSave;
    return (
      <div>
        {props.children}
        <button data-testid="save-link" type="button" onClick={props.onSave}>
          save
        </button>
      </div>
    );
  },
}));

const session = {
  id: "s1",
  name: "Hifz",
  classes: [{ id: "c1", name: "Class A" }],
} as unknown as Session;

describe("RegistrationLinkFormModal", () => {
  let container: HTMLDivElement;
  let root: Root;
  const onSave = vi.fn(async (_body: RegistrationLinkWrite) => true);

  beforeEach(async () => {
    vi.clearAllMocks();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <RegistrationLinkFormModal
          open
          session={session}
          entry={null}
          isPending={false}
          onClose={vi.fn()}
          onSave={onSave}
        />,
      );
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("starts clean and becomes dirty only after an edit", async () => {
    expect(captured.isDirty).toBe(false);
    const title = container.querySelector<HTMLInputElement>("#reg-link-title");
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(title, "New title");
      title?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(captured.isDirty).toBe(true);
  });

  it("converts local day boundaries into workspace-timezone instants", async () => {
    const dates = container.querySelectorAll<HTMLInputElement>("[data-testid='datepicker']");
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(dates[0], "2026-03-08");
      dates[0]?.dispatchEvent(new Event("input", { bubbles: true }));
      setter?.call(dates[1], "2026-03-09");
      dates[1]?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>("[data-testid='save-link']")?.click();
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        opensAt: "2026-03-07T19:00:00.000Z",
        closesAt: "2026-03-09T18:59:59.000Z",
      }),
    );
  });
});
