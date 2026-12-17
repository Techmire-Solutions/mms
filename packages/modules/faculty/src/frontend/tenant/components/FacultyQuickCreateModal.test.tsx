import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Faculty, FacultyMember } from "@mms/contracts";
import { FacultyQuickCreateModal } from "./FacultyQuickCreateModal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  notifySuccess: vi.fn(),
  assertOk: vi.fn(),
}));

vi.mock("../hooks/useFaculty", () => ({
  useFacultyMutations: () => ({ createFaculty: { mutateAsync: mocks.mutateAsync } }),
}));
vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@mms/fe-core/notify", () => ({ notify: { success: mocks.notifySuccess } }));
vi.mock("@mms/fe-core/api/contractError", () => ({ assertContractOk: mocks.assertOk }));

const created = {
  id: "f-new",
  contactId: "c-new",
  name: "Ustadh Zaid",
  status: "active",
} as Faculty;

vi.mock("./FacultyForm", () => ({
  FacultyForm: (props: {
    onSave: (faculty: FacultyMember) => void | Promise<void>;
    onClose: () => void;
  }) => (
    <button type="button" onClick={() => void props.onSave(created)}>
      save-faculty
    </button>
  ),
}));

describe("FacultyQuickCreateModal", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    mocks.mutateAsync.mockReset();
    mocks.notifySuccess.mockReset();
    mocks.assertOk.mockReset();
    mocks.mutateAsync.mockResolvedValue({ body: { faculty: created } });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("creates with the faculty mutation and reports the saved record", async () => {
    const onCreated = vi.fn();
    await act(async () => {
      root.render(<FacultyQuickCreateModal open onClose={vi.fn()} onCreated={onCreated} />);
    });

    await vi.waitFor(() => {
      expect(container.querySelector("button")).not.toBeNull();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>("button")?.click();
    });

    await vi.waitFor(() => {
      expect(onCreated).toHaveBeenCalledWith(created);
    });
    expect(mocks.mutateAsync).toHaveBeenCalledWith({ body: created });
    expect(mocks.assertOk).toHaveBeenCalledTimes(1);
    expect(mocks.notifySuccess).toHaveBeenCalledTimes(1);
  });

  it("renders nothing while closed", () => {
    root.render(<FacultyQuickCreateModal open={false} onClose={vi.fn()} onCreated={vi.fn()} />);
    expect(container.innerHTML).toBe("");
  });
});
