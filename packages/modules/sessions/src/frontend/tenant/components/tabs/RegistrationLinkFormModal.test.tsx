import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RegistrationLinkFormModal } from "./RegistrationLinkFormModal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("../../host/useAcademicTerms", () => ({
  useAcademicTerms: () => ({
    session: { singular: "Session", plural: "Sessions" },
    class: { singular: "Class", plural: "Classes" },
  }),
}));
vi.mock("../../host/useGlobalSettings", () => ({
  useGlobalSettings: () => ({ timezone: "UTC" }),
}));

function findSave(): HTMLButtonElement | null {
  return [...document.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "common.save",
  ) as HTMLButtonElement | null;
}

describe("RegistrationLinkFormModal", () => {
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

  it("disables save for an unchanged edit", async () => {
    await act(async () => {
      root.render(
        <RegistrationLinkFormModal
          open
          session={{ id: "s-1", name: "Fall", classes: [] } as never}
          entry={
            {
              id: "r-1",
              title: "Link A",
              opensAt: null,
              closesAt: null,
              maxSubmissions: null,
              requiresReview: true,
              isActive: true,
              classIds: [],
            } as never
          }
          isPending={false}
          onClose={vi.fn()}
          onSave={vi.fn().mockResolvedValue(true)}
        />,
      );
    });

    expect(findSave()?.disabled).toBe(true);
  });
});
