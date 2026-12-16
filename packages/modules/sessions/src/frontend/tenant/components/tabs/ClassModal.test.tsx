import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClassSchema } from "@mms/contracts";
import { ClassModal } from "./ClassModal";

vi.mock("../../host/useAcademicTerms", () => ({
  useAcademicTerms: () => ({
    session: { singular: "Session", plural: "Sessions" },
    class: { singular: "Class", plural: "Classes" },
    section: { singular: "Section", plural: "Sections" },
  }),
}));
vi.mock("../../host/useAcademicCatalog", () => ({
  useAcademicCatalogItems: () => ({ data: [] }),
  useExaminationSubjects: () => ({ data: [] }),
  useAcademicCatalogActions: () => ({
    save: vi.fn(),
    remove: vi.fn(),
    restore: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("../../host/usePermissions", () => ({
  useModulePermissions: () => ({
    canRead: true,
    canWrite: true,
    canDelete: false,
    canEditSetup: false,
  }),
}));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("../../host/facultyCollection", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../host/facultyCollection")>();
  return {
    ...actual,
    useFacultyDirectory: () => ({
      data: [{ id: "t1", name: "Ustadh Ali", status: "active" }],
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    }),
    useFacultyByIds: () => ({ data: [] }),
  };
});

vi.mock("@mms/fe-core/components/FormModal", () => ({
  FormModal: ({
    title,
    error,
    onSave,
    saveDisabled,
    tabs,
    activeTab,
    onTabChange,
    children,
  }: {
    title: React.ReactNode;
    error?: string;
    onSave?: () => void;
    saveDisabled?: boolean;
    tabs?: readonly { key: string; label: string; badge?: number | string }[];
    activeTab?: string;
    onTabChange?: (key: string) => void;
    children: React.ReactNode;
  }) => (
    <div>
      <h2>{title}</h2>
      {error ? <div role="alert">{error}</div> : null}
      {tabs?.map((tab) => (
        <button
          key={tab.key}
          type="button"
          data-testid={`class-tab-${tab.key}`}
          aria-current={activeTab === tab.key ? "true" : undefined}
          onClick={() => onTabChange?.(tab.key)}
        >
          {tab.label}
          {tab.badge !== undefined ? (
            <span data-testid={`class-tab-${tab.key}-badge`}>{tab.badge}</span>
          ) : null}
        </button>
      ))}
      {children}
      <button data-testid="save-class-btn" type="button" disabled={saveDisabled} onClick={onSave}>
        Save Class
      </button>
    </div>
  ),
}));

describe("ClassModal Component", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("renders class modal with input fields and accessible attributes", async () => {
    await act(async () => {
      root.render(
        <ClassModal
          open={true}
          sessionClass={null}
          onClose={vi.fn()}
          onSave={vi.fn()}
          saving={false}
        />,
      );
    });

    const nameInput = container.querySelector("#class-name") as HTMLInputElement;
    expect(nameInput).not.toBeNull();
    expect(nameInput.name).toBe("name");
    expect(nameInput.getAttribute("aria-invalid")).toBe("false");
  });

  it("disables save for an unchanged class edit", async () => {
    const onSave = vi.fn();
    await act(async () => {
      root.render(
        <ClassModal
          open={true}
          sessionClass={ClassSchema.parse({
            id: "c1",
            name: "Hifz 1",
            minAge: 5,
            maxAge: 10,
            gender: "mixed",
            facultyId: "",
            facultyName: "",
            maxStudents: 20,
            enrolled: 0,
            room: "Room 101",
          })}
          onClose={vi.fn()}
          onSave={onSave}
          saving={false}
        />,
      );
    });
    const saveBtn = container.querySelector("[data-testid='save-class-btn']") as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);
    await act(async () => saveBtn.click());
    expect(onSave).not.toHaveBeenCalled();
  });

  it("validates age range when ageMin is greater than ageMax", async () => {
    const onSave = vi.fn();

    await act(async () => {
      root.render(
        <ClassModal
          open={true}
          sessionClass={ClassSchema.parse({
            id: "c1",
            name: "Hifz 1",
            minAge: 15,
            maxAge: 10,
            gender: "mixed",
            facultyId: "",
            facultyName: "",
            maxStudents: 20,
            enrolled: 0,
            room: "Room 101",
          })}

          onClose={vi.fn()}
          onSave={onSave}
          saving={false}
        />,
      );
    });

    const saveBtn = container.querySelector("[data-testid='save-class-btn']") as HTMLButtonElement;
    const maxAgeInput = container.querySelector("#class-max-age") as HTMLInputElement;
    expect(saveBtn.disabled).toBe(true);
    await act(async () => {
      setInputValue(maxAgeInput, "12");
    });
    await act(async () => {
      saveBtn.click();
    });

    expect(onSave).not.toHaveBeenCalled();
    expect(maxAgeInput.getAttribute("aria-invalid")).toBe("true");
    expect(container.textContent).toContain("common.formPleaseFixErrors");
    expect(container.querySelector("[data-testid='class-tab-general-badge']")?.textContent).toBe(
      "1",
    );

    await act(async () => {
      setInputValue(maxAgeInput, "20");
    });
    expect(maxAgeInput.getAttribute("aria-invalid")).toBe("false");
    expect(container.querySelector("[data-testid='class-tab-general-badge']")).toBeNull();
  });

  it("submits an empty name to show the inline error instead of disabling Save", async () => {
    const onSave = vi.fn();

    await act(async () => {
      root.render(
        <ClassModal
          open={true}
          sessionClass={null}
          onClose={vi.fn()}
          onSave={onSave}
          saving={false}
        />,
      );
    });

    const saveBtn = container.querySelector("[data-testid='save-class-btn']") as HTMLButtonElement;
    await act(async () => {
      saveBtn.click();
    });

    expect(onSave).not.toHaveBeenCalled();
    const nameInput = container.querySelector("#class-name") as HTMLInputElement;
    expect(nameInput.getAttribute("aria-invalid")).toBe("true");
    expect(container.textContent).toContain("common.formPleaseFixErrors");
  });
  it("saves class faculty roles and derives the primary teacher mirror", async () => {
    const onSave = vi.fn();
    await act(async () => {
      root.render(
        <ClassModal
          open={true}
          sessionClass={ClassSchema.parse({
            id: "c1",
            name: "Hifz 1",
            minAge: 5,
            maxAge: 10,
            gender: "mixed",
            facultyId: "",
            facultyName: "",
            facultyRoles: [
              {
                id: "role-1",
                name: "Quran Volunteers",
                sortOrder: 0,
                members: [
                  {
                    id: "member-1",
                    facultyId: "t1",
                    facultyName: "Ustadh Ali",
                    isPrimary: false,
                  },
                ],
              },
            ],
            maxStudents: 20,
            enrolled: 0,
            room: "Room 101",
          })}
          onClose={vi.fn()}
          onSave={onSave}
          saving={false}
        />,
      );
    });

    const facultyTab = container.querySelector(
      "[data-testid='class-tab-faculty']",
    ) as HTMLButtonElement;
    await act(async () => facultyTab.click());
    const roleName = container.querySelector("#class-faculty-role-name-role-1") as HTMLInputElement;
    expect(roleName).not.toBeNull();
    await act(async () => setInputValue(roleName, "Quran Volunteers 2"));
    const saveBtn = container.querySelector("[data-testid='save-class-btn']") as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(false);
    await act(async () => saveBtn.click());

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        facultyRoles: [
          expect.objectContaining({
            id: "role-1",
            name: "Quran Volunteers 2",
            members: [
              expect.objectContaining({
                facultyId: "t1",
                facultyName: "Ustadh Ali",
                isPrimary: true,
              }),
            ],
          }),
        ],
        facultyId: "t1",
        facultyName: "Ustadh Ali",
      }),
    );
  });
});
