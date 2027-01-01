import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ValidationError } from "@mms/contracts";
import { StudentForm } from "./StudentForm";

const state = vi.hoisted(() => ({
  validationErrors: [] as unknown[],
  canWrite: true,
  handleSave: vi.fn(),
  handleLinkedContactSaved: vi.fn(),
}));

vi.mock("../hooks/useStudentFormState", () => ({
  useStudentFormState: () => ({
    t: (key: string) => key,
    dir: "ltr",
    saving: false,
    isDirty: true,
    handleSave: state.handleSave,
    handleLinkedContactSaved: state.handleLinkedContactSaved,
    linkedContact: { id: "cnt-1", name: "Adnan" },
    studentDraft: { contactId: "cnt-1" },
    validationErrors: state.validationErrors,
    validationErrorSummary: (state.validationErrors as ValidationError[]).map((e) => e.message),
    isFieldEnabled: () => true,
    isFieldRequired: () => false,
    getFieldError: () => undefined,
    duplicateErrorKeys: {},
    formInstanceId: "new",
  }),
}));

vi.mock("../host/usePermissions", () => ({
  useModulePermissions: () => ({ canWrite: state.canWrite }),
}));

vi.mock("./StudentFormTabContent", () => ({
  StudentFormTabContent: ({ onEditContact }: { onEditContact?: () => void }) =>
    onEditContact ? (
      <button type="button" data-testid="section-edit" onClick={() => onEditContact()} />
    ) : null,
}));

// A real portal + form: React bubbles its submit through the React tree, not the DOM tree.
vi.mock("../host/ContactEditModal", () => ({
  default: (props: {
    open: boolean;
    initialTab?: string;
    onClose: () => void;
    onSaved: (c: unknown) => void;
  }) =>
    props.open
      ? createPortal(
          <form
            data-testid="contact-form"
            data-tab={props.initialTab}
            onSubmit={(e) => {
              e.preventDefault();
              props.onSaved({ id: "cnt-1" });
              props.onClose();
            }}
          />,
          document.body,
        )
      : null,
}));

const CTA = '[data-testid="student-fix-contact"]';
const find = (selector: string) => document.querySelector<HTMLElement>(selector);

describe("StudentForm linked-contact editing", () => {
  let root: Root;
  let container: HTMLDivElement;
  const render = () => act(() => root.render(<StudentForm onClose={vi.fn()} onSave={vi.fn()} />));

  beforeEach(() => {
    vi.clearAllMocks();
    state.canWrite = true;
    state.validationErrors = [
      { fieldId: "contactRelationships", tabId: "basic", message: "relationships missing" },
    ];
    container = document.body.appendChild(document.createElement("div"));
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("offers Edit contact right after the error banner and opens the owning tab", () => {
    render();
    const banner = find('[role="alert"]');
    const cta = find(CTA);
    expect(cta).not.toBeNull();
    expect(banner!.compareDocumentPosition(cta!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    act(() => cta!.click());
    expect(find('[data-testid="contact-form"]')?.dataset.tab).toBe("relationship");
  });

  it("returns to the registration after saving without submitting the student", () => {
    render();
    act(() => find('[data-testid="section-edit"]')!.click());
    act(() => {
      find('[data-testid="contact-form"]')!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    expect(state.handleLinkedContactSaved).toHaveBeenCalledWith({ id: "cnt-1" });
    expect(find('[data-testid="contact-form"]')).toBeNull();
    expect(state.handleSave).not.toHaveBeenCalled();
  });

  it("hides the button for student-only errors and without contact write access", () => {
    state.validationErrors = [{ fieldId: "grNumber", tabId: "registration", message: "gr" }];
    render();
    expect(find(CTA)).toBeNull();

    state.validationErrors = [{ fieldId: "address", tabId: "basic", message: "address" }];
    state.canWrite = false;
    render();
    expect(find(CTA)).toBeNull();
    expect(find('[data-testid="section-edit"]')).toBeNull();
  });
});
