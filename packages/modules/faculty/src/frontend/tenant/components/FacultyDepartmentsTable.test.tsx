import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FacultyDepartmentEntity } from "@mms/contracts";
import { FacultyDepartmentsTable } from "./FacultyDepartmentsTable";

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

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

const mockDepartments: FacultyDepartmentEntity[] = [
  {
    id: "dept-1",
    workspaceSubdomain: "tenant",
    name: "Islamic Studies",
    description: "Core Islamic sciences",
    status: "active",
    designationCount: 3,
  },
  {
    id: "dept-2",
    workspaceSubdomain: "tenant",
    name: "Hadith",
    description: null,
    status: "inactive",
    designationCount: 0,
  },
];

describe("FacultyDepartmentsTable", () => {
  let container: HTMLDivElement;
  let root: Root;
  const onEdit = vi.fn();
  const onDelete = vi.fn();

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    onEdit.mockClear();
    onDelete.mockClear();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("renders table headers and rows with department details", async () => {
    await act(async () => {
      root.render(
        <FacultyDepartmentsTable
          departments={mockDepartments}
          isPending={false}
          isLoading={false}
          onEdit={onEdit}
          onDelete={onDelete}
        />,
      );
    });

    const headers = container.querySelectorAll("th");
    expect(headers.length).toBe(5);
    expect(container.textContent).toContain("faculty.setup.departmentDescription");
    expect(container.textContent).toContain("faculty.setup.departmentDesignationCount");
    expect(container.textContent).toContain("Islamic Studies");
    expect(container.textContent).toContain("Core Islamic sciences");
    expect(container.textContent).toContain("Hadith");
    expect(container.textContent).toContain("faculty.status.active");
    expect(container.textContent).toContain("faculty.status.inactive");
    expect(container.textContent).not.toContain("faculty.setup.departmentCode");
    expect(container.textContent).not.toContain("faculty.setup.parentDepartment");
  });

  it("triggers onEdit when edit action button is clicked", async () => {
    await act(async () => {
      root.render(
        <FacultyDepartmentsTable
          departments={mockDepartments}
          isPending={false}
          isLoading={false}
          onEdit={onEdit}
          onDelete={onDelete}
        />,
      );
    });

    await openRowMenu(container, "Hadith");

    const editItem = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === "common.edit Hadith",
    );
    expect(editItem).toBeDefined();

    await act(async () => {
      editItem!.click();
    });

    expect(onEdit).toHaveBeenCalledWith(mockDepartments[1]);
  });

  it("triggers onDelete when delete action button is clicked", async () => {
    await act(async () => {
      root.render(
        <FacultyDepartmentsTable
          departments={mockDepartments}
          isPending={false}
          isLoading={false}
          onEdit={onEdit}
          onDelete={onDelete}
        />,
      );
    });

    await openRowMenu(container, "Hadith");

    const deleteItem = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === "common.delete Hadith",
    );
    expect(deleteItem).toBeDefined();

    await act(async () => {
      deleteItem!.click();
    });

    expect(onDelete).toHaveBeenCalledWith(mockDepartments[1]);
  });

  it("hides row actions when canWrite is false", async () => {
    await act(async () => {
      root.render(
        <FacultyDepartmentsTable
          departments={mockDepartments}
          isPending={false}
          isLoading={false}
          canWrite={false}
          onEdit={onEdit}
          onDelete={onDelete}
        />,
      );
    });

    expect(container.querySelector('tbody button[aria-haspopup="menu"]')).toBeNull();
  });

  it("displays empty state row when no departments exist and not loading", async () => {
    await act(async () => {
      root.render(
        <FacultyDepartmentsTable
          departments={[]}
          isPending={false}
          isLoading={false}
          onEdit={onEdit}
          onDelete={onDelete}
        />,
      );
    });

    expect(container.textContent).toContain("faculty.setup.noDepartments");
  });
});
