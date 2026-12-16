import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}:${JSON.stringify(vars)}` : key,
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
    headerExtra,
    saveLabel,
    onSave,
    saveDisabled,
    tabs,
    activeTab,
    onTabChange,
    children,
  }: {
    title: React.ReactNode;
    error?: string | readonly (string | { message: string; onSelect?: () => void })[];
    headerExtra?: React.ReactNode;
    saveLabel?: string;
    onSave?: () => void;
    saveDisabled?: boolean;
    tabs?: readonly { key: string; label: string; badge?: number | string }[];
    activeTab?: string;
    onTabChange?: (key: string) => void;
    children: React.ReactNode;
  }) => {
    const messages = error ? (Array.isArray(error) ? [...error] : [error]) : [];
    return (
      <div>
        <h2>{title}</h2>
        {headerExtra}
        {messages.length > 0 ? (
          <div role="alert">
            {messages.map((message, index) => {
              const item = typeof message === "string" ? { message } : message;
              return item.onSelect ? (
                <button
                  key={`${item.message}-${index}`}
                  type="button"
                  data-testid={`class-error-${index}`}
                  onClick={item.onSelect}
                >
                  {item.message}
                </button>
              ) : (
                <p key={`${item.message}-${index}`}>{item.message}</p>
              );
            })}
          </div>
        ) : null}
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
          {saveLabel ?? "Save Class"}
        </button>
      </div>
    );
  },
}));

describe("ClassModal Component", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  const renderModal = (ui: React.ReactElement) =>
    act(async () => {
      root.render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
    });

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient();
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("renders 4 tabs, mode-aware create label, and blank zero placeholders", async () => {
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

    expect(container.querySelector("[data-testid='class-tab-basics']")).not.toBeNull();
    expect(container.querySelector("[data-testid='class-tab-people']")).not.toBeNull();
    expect(container.querySelector("[data-testid='class-tab-fees']")).not.toBeNull();
    expect(container.querySelector("[data-testid='class-tab-more']")).not.toBeNull();
    expect(container.querySelector("[data-testid='save-class-btn']")?.textContent).toContain(
      "sessions.classes.action.create",
    );

    const nameInput = container.querySelector("#class-name") as HTMLInputElement;
    expect(nameInput).not.toBeNull();
    expect(nameInput.name).toBe("name");
    expect(nameInput.getAttribute("aria-invalid")).toBe("false");
    expect((container.querySelector("#class-min-age") as HTMLInputElement).value).toBe("");
  });

  it("disables save for an unchanged class edit and uses save label", async () => {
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
    expect(saveBtn.textContent).toBe("sessions.classes.action.save");
    expect(saveBtn.disabled).toBe(true);
    await act(async () => saveBtn.click());
    expect(onSave).not.toHaveBeenCalled();
  });

  it("validates age range with specific message and basics badge", async () => {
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
    expect(container.textContent).toContain("sessions.classes.validation.maxAgeBeforeMin");
    expect(container.querySelector("[data-testid='class-tab-basics-badge']")?.textContent).toBe(
      "1",
    );

    await act(async () => {
      setInputValue(maxAgeInput, "20");
    });
    expect(maxAgeInput.getAttribute("aria-invalid")).toBe("false");
    expect(container.querySelector("[data-testid='class-tab-basics-badge']")).toBeNull();
  });

  it("submits an empty name to show specific inline error instead of disabling Save", async () => {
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
    expect(container.textContent).toContain("sessions.classes.validation.nameRequired");
  });

  it("jumps to the Fees tab and displays inline fee errors on invalid save", async () => {
    const onSave = vi.fn();
    await act(async () => {
      root.render(
        <ClassModal
          open={true}
          sessionClass={null}
          initialDraft={{ name: "Hifz A" }}
          sessionBaseFee={500}
          sessionCurrency="PKR"
          onClose={vi.fn()}
          onSave={onSave}
          saving={false}
        />,
      );
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>("[data-testid='class-tab-fees']")?.click();
    });
    expect(container.textContent).toContain("sessions.classes.fees.sessionBaseFeeHint");

    const addFeeBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("sessions.classes.detail.fees.add"),
    );
    await act(async () => addFeeBtn?.click());

    await act(async () => {
      container.querySelector<HTMLButtonElement>("[data-testid='class-tab-basics']")?.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>("[data-testid='save-class-btn']")?.click();
    });

    expect(onSave).not.toHaveBeenCalled();
    expect(
      container.querySelector("[data-testid='class-tab-fees']")?.getAttribute("aria-current"),
    ).toBe("true");
    expect(container.textContent).toContain("sessions.classes.validation.feeAmountPositive");
    expect(container.querySelector("[data-testid='class-tab-fees-badge']")?.textContent).toBe("1");

    const feeAmountInput = container.querySelector<HTMLInputElement>("input[id^='fee-amount-']");
    expect(feeAmountInput).not.toBeNull();
    await act(async () => {
      if (feeAmountInput) setInputValue(feeAmountInput, "500");
    });
    expect(container.textContent).not.toContain("sessions.classes.validation.feeAmountPositive");
    expect(container.querySelector("[data-testid='class-tab-fees-badge']")).toBeNull();
  });

  it("shows pre-fill banner and resets draft when Start blank is clicked", async () => {
    await act(async () => {
      root.render(
        <ClassModal
          open={true}
          sessionClass={null}
          initialDraft={{ name: "Tajweed A 2", minAge: 8, maxAge: 12, maxStudents: 25 }}
          seededFromName="Tajweed A"
          onClose={vi.fn()}
          onSave={vi.fn()}
          saving={false}
        />,
      );
    });

    expect(container.textContent).toContain("sessions.classes.form.prefilledBanner");
    expect((container.querySelector("#class-name") as HTMLInputElement).value).toBe("Tajweed A 2");

    const startBlankBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("sessions.classes.form.startBlank"),
    );
    await act(async () => startBlankBtn?.click());

    expect(container.textContent).not.toContain("sessions.classes.form.prefilledBanner");
    expect((container.querySelector("#class-name") as HTMLInputElement).value).toBe("");
    expect((container.querySelector("#class-capacity") as HTMLInputElement).value).toBe("");
  });

  it("saves class faculty roles from the People tab and derives the primary teacher mirror", async () => {
    const onSave = vi.fn();
    await renderModal(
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

    const peopleTab = container.querySelector(
      "[data-testid='class-tab-people']",
    ) as HTMLButtonElement;
    await act(async () => peopleTab.click());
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
