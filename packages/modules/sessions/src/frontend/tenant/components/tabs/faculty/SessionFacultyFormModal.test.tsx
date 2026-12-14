import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionFacultyFormModal } from "./SessionFacultyFormModal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

function findSave(): HTMLButtonElement {
  const button = [...document.querySelectorAll("button")].find(
    (candidate) => candidate.textContent?.trim() === "common.save",
  );
  if (!button) throw new Error("save button not found");
  return button as HTMLButtonElement;
}

describe("SessionFacultyFormModal validation", () => {
  let container: HTMLDivElement;
  let root: Root;
  const onSave = vi.fn();

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    onSave.mockReset();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  const render = (facultyId: string, role: string, customRole: string) =>
    act(async () => {
      root.render(
        <SessionFacultyFormModal
          open
          onClose={vi.fn()}
          editingFaculty={null}
          saving={false}
          facultyId={facultyId}
          onFacultyIdChange={vi.fn()}
          role={role}
          onRoleChange={vi.fn()}
          customRole={customRole}
          onCustomRoleChange={vi.fn()}
          status="active"
          onStatusChange={vi.fn()}
          allFaculty={[]}
          onSave={onSave}
        />,
      );
    });

  it("validates a missing faculty instead of disabling save", async () => {
    await render("", "Teacher", "");
    const save = findSave();
    expect(save.disabled).toBe(false);
    await act(async () => save.click());
    expect(onSave).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("common.formPleaseFixErrors");
  });

  it("disables save for an unchanged edit", async () => {
    await act(async () => {
      root.render(
        <SessionFacultyFormModal
          open
          onClose={vi.fn()}
          editingFaculty={{ id: "sf-1" } as never}
          saving={false}
          facultyId="f-1"
          onFacultyIdChange={vi.fn()}
          role="Teacher"
          onRoleChange={vi.fn()}
          customRole=""
          onCustomRoleChange={vi.fn()}
          status="active"
          onStatusChange={vi.fn()}
          allFaculty={[]}
          onSave={onSave}
        />,
      );
    });
    expect(findSave().disabled).toBe(true);
    const form = document.querySelector("form#session-faculty-form");
    await act(async () => {
      form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(onSave).not.toHaveBeenCalled();
  });

  it("validates an empty custom role", async () => {
    await render("f-1", "Custom", "");
    const save = findSave();
    expect(save.disabled).toBe(false);
    await act(async () => save.click());
    expect(onSave).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("common.formPleaseFixErrors");
  });
});
