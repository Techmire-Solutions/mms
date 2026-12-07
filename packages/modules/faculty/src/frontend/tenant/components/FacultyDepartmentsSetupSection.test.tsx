import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FacultyDepartmentsSetupSection } from "./FacultyDepartmentsSetupSection";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function openRowMenu(container: HTMLElement, rowText: string): Promise<void> {
  const row = [...container.querySelectorAll("tbody tr")].find((tr) =>
    tr.textContent?.includes(rowText),
  );
  const trigger = row?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
  if (!trigger) throw new Error(`row actions trigger not found for ${rowText}`);
  await act(async () => {
    trigger.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    trigger.click();
  });
}

const mockSaveMutateAsync = vi
  .fn()
  .mockResolvedValue({ id: "dept-3", name: "Fiqh & Law", code: "fiqh-law" });
const mockDeleteMutateAsync = vi.fn().mockResolvedValue(undefined);
let mockDepartmentsData = [
  { id: "dept-1", workspaceSubdomain: "tenant", name: "Quranic Studies", code: "quranic-studies" },
  { id: "dept-2", workspaceSubdomain: "tenant", name: "Hadith Sciences", code: "hadith-sciences" },
];

vi.mock("../hooks/useFacultyDepartments", () => ({
  useFacultyDepartments: () => ({
    data: mockDepartmentsData,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useSaveFacultyDepartment: () => ({
    mutateAsync: mockSaveMutateAsync,
    isPending: false,
  }),
  useDeleteFacultyDepartment: () => ({
    mutateAsync: mockDeleteMutateAsync,
    isPending: false,
  }),
  useRestoreFacultyDepartment: () => ({
    mutateAsync: vi.fn().mockResolvedValue(undefined),
    isPending: false,
  }),
}));

vi.mock("../hooks/useFacultyTsrQueries", () => ({
  useFacultyContractList: () => ({
    data: { faculty: [{ id: "fac-1", name: "Prof. Tariq" }] },
    isLoading: false,
  }),
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      if (params?.name) return `${key} ${params.name}`;
      return key;
    },
  }),
}));

vi.mock("@mms/fe-core/notify", () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("FacultyDepartmentsSetupSection", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    mockSaveMutateAsync.mockClear();
    mockDeleteMutateAsync.mockClear();
    mockDepartmentsData = [
      {
        id: "dept-1",
        workspaceSubdomain: "tenant",
        name: "Quranic Studies",
        code: "quranic-studies",
      },
      {
        id: "dept-2",
        workspaceSubdomain: "tenant",
        name: "Hadith Sciences",
        code: "hadith-sciences",
      },
    ];
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("renders work-directory departments table without section-header add", async () => {
    await act(async () => {
      root.render(<FacultyDepartmentsSetupSection />);
    });

    expect(container.textContent).toContain("Quranic Studies");
    expect(container.textContent).toContain("Hadith Sciences");
    expect(container.textContent).toContain("common.filters");
    expect(container.textContent).toContain("common.columns.trigger");
    expect(
      container.querySelector('input[placeholder="faculty.setup.searchDepartments"]'),
    ).not.toBeNull();

    const addBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("faculty.setup.addDepartment"),
    );
    expect(addBtn).toBeUndefined();
  });

  it("opens edit modal when edit button in table is clicked", async () => {
    await act(async () => {
      root.render(<FacultyDepartmentsSetupSection />);
    });

    await openRowMenu(container, "Quranic Studies");
    const editItem = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === "common.edit Quranic Studies",
    );
    expect(editItem).toBeDefined();

    await act(async () => {
      editItem!.click();
    });

    const modalInput = document.querySelector<HTMLInputElement>("#department-form-name");
    expect(modalInput).not.toBeNull();
    expect(modalInput?.value).toBe("Quranic Studies");
  });

  it("opens confirm dialog when delete button is clicked and confirms", async () => {
    await act(async () => {
      root.render(<FacultyDepartmentsSetupSection />);
    });

    await openRowMenu(container, "Quranic Studies");
    const deleteItem = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === "common.delete Quranic Studies",
    );
    expect(deleteItem).toBeDefined();

    await act(async () => {
      deleteItem!.click();
    });

    // Alert dialog opens
    expect(document.body.textContent).toContain("faculty.setup.deleteDepartment");
    const confirmBtn = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "common.delete",
    );
    expect(confirmBtn).not.toBeUndefined();

    await act(async () => {
      confirmBtn!.click();
    });

    expect(mockDeleteMutateAsync).toHaveBeenCalledWith("dept-1");
  });
});
