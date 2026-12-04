import { describe, expect, it, vi, beforeEach } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { AddUserModal } from "./AddUserModal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("framer-motion", () => {
  const comp = ({ children, ...props }: React.ComponentProps<"div">) => (
    <div {...props}>{children}</div>
  );
  return {
    m: new Proxy({}, { get: () => comp }),
    motion: {
      div: comp,
    },
    AnimatePresence: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  };
});

const mockAuthUser = vi.hoisted(() => ({
  role: "admin",
  workspaceSubdomain: "demo",
}));

vi.mock("@mms/fe-core/auth/AuthContext", () => ({
  useAuth: () => ({ user: mockAuthUser }),
}));

vi.mock("../host/useGlobalSettings", () => ({
  useGlobalSettings: () => ({
    passwordPolicy: "strong",
    dateFormat: "YYYY-MM-DD",
  }),
}));

vi.mock("../host/useUsersConfig", () => ({
  useUsersConfig: () => ({
    customFields: [],
    settings: { workspaceRoles: [] },
  }),
}));

vi.mock("@mms/fe-core/components/FormModal", () => ({
  FormModal: ({
    title,
    subtitle,
    children,
  }: {
    title?: React.ReactNode;
    subtitle?: React.ReactNode;
    children?: React.ReactNode;
  }) => (
    <div data-testid="form-modal">
      <h2>{title}</h2>
      <h3>{subtitle}</h3>
      {children}
    </div>
  ),
}));

vi.mock("./AddUserModalStep1", () => ({
  Step1: ({
    form: _form,
    setForm,
    errors,
  }: {
    form: unknown;
    setForm: React.Dispatch<React.SetStateAction<Record<string, unknown>>>;
    errors: unknown;
  }) => (
    <div data-testid="step-1">
      <span data-testid="step1-errors">{JSON.stringify(errors)}</span>
      <button
        data-testid="pick-contact-btn"
        onClick={() =>
          setForm((prev: Record<string, unknown>) => ({
            ...prev,
            contactId: "c1",
            name: "John Doe",
            email: "john@example.com",
            phone: "+1234567890",
          }))
        }
      >
        Pick Contact
      </button>
      <button
        data-testid="pick-duplicate-contact-btn"
        onClick={() =>
          setForm((prev: Record<string, unknown>) => ({
            ...prev,
            contactId: "c2",
            name: "Duplicate",
            email: "duplicate@example.com",
          }))
        }
      >
        Pick Duplicate
      </button>
    </div>
  ),
}));

vi.mock("./AddUserModalStep2", () => ({
  Step2: ({
    form: _form,
    setForm,
    errors,
  }: {
    form: unknown;
    setForm: React.Dispatch<React.SetStateAction<Record<string, unknown>>>;
    errors: unknown;
  }) => (
    <div data-testid="step-2">
      <span data-testid="step2-errors">{JSON.stringify(errors)}</span>
      <button
        data-testid="pick-role-btn"
        onClick={() => setForm((prev: Record<string, unknown>) => ({ ...prev, role: "teacher" }))}
      >
        Pick Role
      </button>
      <button
        data-testid="pick-admin-role-btn"
        onClick={() => setForm((prev: Record<string, unknown>) => ({ ...prev, role: "ADMIN" }))}
      >
        Pick Admin Role
      </button>
    </div>
  ),
}));

vi.mock("./AddUserModalStep3", () => ({
  Step3: ({ errors }: { errors?: unknown }) => (
    <div data-testid="step-3">
      <span data-testid="step3-errors">{JSON.stringify(errors)}</span>
    </div>
  ),
}));

describe("AddUserModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser.role = "admin";
    mockAuthUser.workspaceSubdomain = "demo";
  });

  it("validates step 1 contact selection before allowing next step", () => {
    const onClose = vi.fn();
    const onAdd = vi.fn();

    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => {
      root.render(
        <AddUserModal onClose={onClose} onAdd={onAdd} existingEmails={["duplicate@example.com"]} />,
      );
    });

    expect(container.querySelector('[data-testid="step-1"]')).not.toBeNull();

    // Click Next without contact selected
    const nextBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("users.addNext"),
    );
    act(() => {
      nextBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    // Still on step 1 due to validation error
    expect(container.querySelector('[data-testid="step-1"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="step1-errors"]')?.textContent).toContain(
      "users.addErrorContact",
    );

    act(() => {
      root.unmount();
    });
  });

  it("prevents progressing if selected contact email already exists", () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => {
      root.render(
        <AddUserModal
          onClose={vi.fn()}
          onAdd={vi.fn()}
          existingEmails={["duplicate@example.com"]}
        />,
      );
    });

    const duplicateBtn = container.querySelector('[data-testid="pick-duplicate-contact-btn"]');
    act(() => {
      duplicateBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const nextBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("users.addNext"),
    );
    act(() => {
      nextBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(container.querySelector('[data-testid="step1-errors"]')?.textContent).toContain(
      "users.addErrorContactExists",
    );

    act(() => {
      root.unmount();
    });
  });

  it("progresses through step 1, step 2, and submits in step 3", async () => {
    const onClose = vi.fn();
    const onAdd = vi.fn().mockResolvedValue(undefined);

    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => {
      root.render(<AddUserModal onClose={onClose} onAdd={onAdd} />);
    });

    // Step 1: Pick valid contact
    const pickContactBtn = container.querySelector('[data-testid="pick-contact-btn"]');
    act(() => {
      pickContactBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    // Go to Step 2
    let nextBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("users.addNext"),
    );
    act(() => {
      nextBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector('[data-testid="step-2"]')).not.toBeNull();

    // Step 2: Pick role
    const pickRoleBtn = container.querySelector('[data-testid="pick-role-btn"]');
    act(() => {
      pickRoleBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    // Go to Step 3
    nextBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("users.addNext"),
    );
    act(() => {
      nextBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector('[data-testid="step-3"]')).not.toBeNull();

    // Step 3: Submit Create
    const createBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("users.addCreate"),
    );
    await act(async () => {
      createBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        contactId: "c1",
        name: "John Doe",
        email: "john@example.com",
        role: "teacher",
      }),
    );

    // The created-account summary stays mounted; Done closes the modal.
    expect(onClose).not.toHaveBeenCalled();
    expect(container.textContent).toContain("users.addSuccessTitle");
    const doneBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("common.close"),
    );
    act(() => {
      doneBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onClose).toHaveBeenCalled();

    act(() => {
      root.unmount();
    });
  });

  it("allows a workspace Super User (SUPER_USER) to add a new Admin with normalized role and workspaceSubdomain", async () => {
    mockAuthUser.role = "SUPER_USER";
    mockAuthUser.workspaceSubdomain = "demo";
    const onClose = vi.fn();
    const onAdd = vi.fn().mockResolvedValue(undefined);

    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => {
      root.render(<AddUserModal onClose={onClose} onAdd={onAdd} />);
    });

    const pickContactBtn = container.querySelector('[data-testid="pick-contact-btn"]');
    act(() => {
      pickContactBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    let nextBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("users.addNext"),
    );
    act(() => {
      nextBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const pickAdminBtn = container.querySelector('[data-testid="pick-admin-role-btn"]');
    act(() => {
      pickAdminBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    nextBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("users.addNext"),
    );
    act(() => {
      nextBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const createBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("users.addCreate"),
    );
    await act(async () => {
      createBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        contactId: "c1",
        email: "john@example.com",
        role: "admin",
        workspaceSubdomain: "demo",
      }),
    );

    act(() => {
      root.unmount();
    });
  });
});
