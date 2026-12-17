import React, { act, useCallback, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FacultyMember } from "@mms/contracts";
import type {
  SessionsFacultyQuickCreateComponent,
  SessionsFacultyQuickCreateProps,
} from "../../../host";
import type { Class } from "../../../lib/sessionsData";
import { EMPTY_CLASS } from "./classDetailDraftDefaults";
import { ClassDetailFacultyTab } from "./ClassDetailFacultyTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}:${Object.values(vars).join(",")}` : key,
  }),
}));

const ali: FacultyMember = { id: "f1", contactId: "c1", name: "Ustadh Ali", status: "active" };
const bilal: FacultyMember = { id: "f2", contactId: "c2", name: "Ustadh Bilal", status: "active" };
const newFaculty: FacultyMember = {
  id: "f3",
  contactId: "c3",
  name: "Ustadh Zaid",
  status: "active",
};

function FakeQuickCreate({ open, onCreated }: SessionsFacultyQuickCreateProps) {
  return open ? (
    <button type="button" onClick={() => onCreated(newFaculty)}>
      quick-save
    </button>
  ) : null;
}

function Harness({
  initialRoles,
  quickCreate,
}: {
  initialRoles: Class["facultyRoles"];
  quickCreate?: SessionsFacultyQuickCreateComponent;
}) {
  const [classDraft, setClassDraft] = useState<Class>({
    ...EMPTY_CLASS,
    facultyRoles: initialRoles,
  });
  const updateDraft = useCallback(
    <K extends keyof Class>(field: K, value: Class[K]) =>
      setClassDraft((prev) => ({ ...prev, [field]: value })),
    [],
  );
  return (
    <ClassDetailFacultyTab
      classDraft={classDraft}
      updateDraft={updateDraft}
      errors={{}}
      activeFaculty={[ali, bilal]}
      allFaculty={[ali, bilal]}
      QuickCreateFacultyModal={quickCreate}
    />
  );
}

describe("ClassDetailFacultyTab", () => {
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

  it("adds a role first and then lets the user add multiple faculty to it", async () => {
    await act(async () => root.render(<Harness initialRoles={[]} />));
    expect(container.textContent).toContain("sessions.classes.faculty.rolesEmpty");

    const roleTrigger = container.querySelector<HTMLElement>(
      '[role="combobox"][aria-label="sessions.classes.faculty.selectRole"]',
    );
    await act(async () => roleTrigger?.click());
    const roleOptions = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'));
    const optionText = roleOptions.map((option) => option.textContent ?? "").join(" ");
    expect(optionText).toContain("sessions.classes.faculty.role.teacher");
    expect(optionText).toContain("sessions.classes.faculty.role.assistantTeacher");
    expect(optionText).toContain("sessions.classes.faculty.role.volunteer");
    const teacherOption = roleOptions.find((option) =>
      option.textContent?.includes("sessions.classes.faculty.role.teacher"),
    );
    expect(teacherOption).toBeDefined();
    await act(async () => teacherOption?.click());
    expect(container.textContent).toContain("sessions.classes.faculty.role.teacher");

    const addSelect = container.querySelector<HTMLSelectElement>(
      'select[id^="class-faculty-add-member-"]',
    );
    expect(addSelect).not.toBeNull();
    await act(async () => {
      if (addSelect) {
        addSelect.value = "f1";
        addSelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    const addFacultyButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("sessions.classes.faculty.addFaculty"),
    );
    await act(async () => addFacultyButton?.click());
    expect(container.textContent).toContain("Ustadh Ali");
    expect(container.textContent).toContain("sessions.classes.faculty.classTeacherBadge");

    const secondSelect = container.querySelector<HTMLSelectElement>(
      'select[id^="class-faculty-add-member-"]',
    );
    await act(async () => {
      if (secondSelect) {
        secondSelect.value = "f2";
        secondSelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    const addSecondButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("sessions.classes.faculty.addFaculty"),
    );
    await act(async () => addSecondButton?.click());
    expect(container.textContent).toContain("Ustadh Bilal");
    expect(container.querySelectorAll("li[id^='class-faculty-member-']")).toHaveLength(2);
    expect(
      Array.from(container.querySelectorAll("button")).filter(
        (button) => button.getAttribute("aria-pressed") === "true",
      ),
    ).toHaveLength(1);
  });

  it("adds a custom role through the creatable role picker", async () => {
    await act(async () => root.render(<Harness initialRoles={[]} />));
    const roleTrigger = container.querySelector<HTMLElement>(
      '[role="combobox"][aria-label="sessions.classes.faculty.selectRole"]',
    );
    await act(async () => roleTrigger?.click());
    const customInput = document.querySelector<HTMLInputElement>(
      'input[aria-label="sessions.classes.faculty.roleNamePlaceholder"]',
    );
    expect(customInput).not.toBeNull();
    await act(async () => {
      if (customInput) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        setter?.call(customInput, "Quran Volunteers");
        customInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    const addButton = Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent === "common.add",
    );
    await act(async () => addButton?.click());
    const customName = container.querySelector<HTMLInputElement>(
      'input[id^="class-faculty-role-name-"]',
    );
    expect(customName?.value).toBe("Quran Volunteers");
  });

  it("changes the primary teacher and keeps at most one primary", async () => {
    await act(async () =>
      root.render(
        <Harness
          initialRoles={[
            {
              id: "role-1",
              systemKey: "teacher",
              sortOrder: 0,
              members: [
                { id: "member-1", facultyId: "f1", facultyName: "Ustadh Ali", isPrimary: true },
                {
                  id: "member-2",
                  facultyId: "f2",
                  facultyName: "Ustadh Bilal",
                  isPrimary: false,
                },
              ],
            },
          ]}
        />,
      ),
    );

    const makePrimary = Array.from(container.querySelectorAll("button")).find((button) =>
      button.getAttribute("aria-label")?.startsWith("sessions.classes.faculty.makePrimaryNamed:"),
    );
    await act(async () => makePrimary?.click());
    const primaryButtons = Array.from(container.querySelectorAll("button")).filter(
      (button) => button.getAttribute("aria-pressed") === "true",
    );
    expect(primaryButtons).toHaveLength(1);
    expect(container.textContent).toContain("sessions.classes.faculty.classTeacherBadge");
  });

  it("replaces a lone class teacher in one click from the quick picker", async () => {
    await act(async () => root.render(<Harness initialRoles={[]} />));
    const quickSelect = container.querySelector<HTMLSelectElement>("#class-quick-teacher");
    expect(quickSelect).not.toBeNull();
    await act(async () => {
      if (quickSelect) {
        quickSelect.value = "f2";
        quickSelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    expect(quickSelect?.value).toBe("f2");
    expect(container.textContent).toContain("Ustadh Bilal");

    await act(async () => {
      if (quickSelect) {
        quickSelect.value = "f1";
        quickSelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    expect(quickSelect?.value).toBe("f1");
    expect(container.querySelectorAll("li[id^='class-faculty-member-']")).toHaveLength(1);
    expect(container.textContent).toContain("sessions.classes.faculty.classTeacherBadge");
  });
  it("promotes the remaining member when the primary is removed", async () => {
    await act(async () =>
      root.render(
        <Harness
          initialRoles={[
            {
              id: "role-1",
              systemKey: "teacher",
              sortOrder: 0,
              members: [
                { id: "member-1", facultyId: "f1", facultyName: "Ustadh Ali", isPrimary: true },
                {
                  id: "member-2",
                  facultyId: "f2",
                  facultyName: "Ustadh Bilal",
                  isPrimary: false,
                },
              ],
            },
          ]}
        />,
      ),
    );

    const removeAli = Array.from(container.querySelectorAll("button")).find((button) =>
      button.getAttribute("aria-label")?.startsWith("sessions.classes.faculty.removeMember:"),
    );
    await act(async () => removeAli?.click());
    expect(container.querySelectorAll("li[id^='class-faculty-member-']")).toHaveLength(1);
    const primaryButtons = Array.from(container.querySelectorAll("button")).filter(
      (button) => button.getAttribute("aria-pressed") === "true",
    );
    expect(primaryButtons).toHaveLength(1);
    expect(container.textContent).toContain("Ustadh Bilal");
  });
  it("opens the add-new-faculty flow from a role card and adds the created person", async () => {
    await act(async () =>
      root.render(
        <Harness
          initialRoles={[
            {
              id: "role-assistant",
              systemKey: "assistant_teacher",
              sortOrder: 0,
              members: [],
            },
          ]}
          quickCreate={FakeQuickCreate}
        />,
      ),
    );

    const roleCard = container.querySelector<HTMLElement>('[id^="class-faculty-role-"]');
    expect(roleCard).not.toBeNull();
    const addNew = Array.from(roleCard?.querySelectorAll("button") ?? []).find((button) =>
      button.textContent?.includes("sessions.classes.faculty.addNewFaculty"),
    );
    expect(addNew).toBeDefined();
    await act(async () => addNew?.click());
    const save = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "quick-save",
    );
    expect(save).toBeDefined();
    await act(async () => save?.click());

    expect(container.textContent).toContain("Ustadh Zaid");
    expect(container.textContent).toContain("sessions.classes.faculty.classTeacherBadge");
  });

  it("opens the add-new-faculty flow from the quick teacher field", async () => {
    await act(async () => root.render(<Harness initialRoles={[]} quickCreate={FakeQuickCreate} />));

    const addNew = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("sessions.classes.faculty.addNewFaculty"),
    );
    expect(addNew).toBeDefined();
    await act(async () => addNew?.click());
    const save = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "quick-save",
    );
    await act(async () => save?.click());

    const quickTeacher = container.querySelector<HTMLSelectElement>("#class-quick-teacher");
    expect(quickTeacher?.value).toBe("f3");
    expect(container.textContent).toContain("Ustadh Zaid");
  });
});
