import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MessagingTemplateActionButtons } from "./MessagingTemplateActionButtons";
import type { MessageTemplate } from "@mms/contracts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

describe("MessagingTemplateActionButtons", () => {
  let container: HTMLDivElement;
  let root: Root;

  const systemTemplate: MessageTemplate = {
    id: "sys_welcome",
    label: "Welcome",
    category: "general",
    channel: "all",
    body: "Welcome to MMS!",
  };

  const customTemplate: MessageTemplate = {
    id: "custom_reminder",
    label: "Fee Reminder",
    category: "financial",
    channel: "sms",
    body: "Please submit fees soon.",
  };

  beforeEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
      configurable: true,
      writable: true,
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    document.body.innerHTML = "";
    vi.clearAllMocks();
  });

  function menuItems(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  }

  it("offers copy as a menu command and dispatches onCopy with the body", async () => {
    const onCopy = vi.fn();
    await act(async () => {
      root.render(
        <MessagingTemplateActionButtons
          open
          template={systemTemplate}
          canWrite={false}
          onCopy={onCopy}
          onDuplicate={vi.fn()}
          onEdit={vi.fn()}
          onDeleteRequest={vi.fn()}
        />,
      );
    });

    const copyItem = menuItems().find((item) => item.textContent === "messaging.copyTemplate");
    expect(copyItem).toBeDefined();
    await act(async () => {
      copyItem!.click();
    });

    expect(onCopy).toHaveBeenCalledWith("Welcome to MMS!");
  });

  it("offers duplicate when canWrite is true", async () => {
    const onDuplicate = vi.fn();
    await act(async () => {
      root.render(
        <MessagingTemplateActionButtons
          open
          template={systemTemplate}
          canWrite={true}
          onCopy={vi.fn()}
          onDuplicate={onDuplicate}
          onEdit={vi.fn()}
          onDeleteRequest={vi.fn()}
        />,
      );
    });

    const duplicateItem = menuItems().find(
      (item) => item.textContent === "messaging.duplicateTemplate",
    );
    expect(duplicateItem).toBeDefined();
    await act(async () => {
      duplicateItem!.click();
    });

    expect(onDuplicate).toHaveBeenCalledWith(systemTemplate);
  });

  it("keeps read-only custom templates to copy only", async () => {
    await act(async () => {
      root.render(
        <MessagingTemplateActionButtons
          open
          template={customTemplate}
          canWrite={false}
          onCopy={vi.fn()}
          onDuplicate={vi.fn()}
          onEdit={vi.fn()}
          onDeleteRequest={vi.fn()}
        />,
      );
    });

    expect(menuItems().map((item) => item.textContent)).toEqual(["messaging.copyTemplate"]);
    expect(document.body.textContent).not.toContain("messaging.tagSystem");
  });

  it("adds edit and destructive delete for custom templates when canWrite is true", async () => {
    const onEdit = vi.fn();
    const onDeleteRequest = vi.fn();
    await act(async () => {
      root.render(
        <MessagingTemplateActionButtons
          open
          template={customTemplate}
          canWrite={true}
          onCopy={vi.fn()}
          onDuplicate={vi.fn()}
          onEdit={onEdit}
          onDeleteRequest={onDeleteRequest}
        />,
      );
    });

    const editItem = menuItems().find((item) => item.textContent === "common.edit");
    const deleteItem = menuItems().find((item) => item.textContent === "common.delete");
    expect(editItem).toBeDefined();
    expect(deleteItem).toBeDefined();
    expect(deleteItem?.getAttribute("data-variant")).toBe("destructive");

    await act(async () => {
      editItem!.click();
    });
    expect(onEdit).toHaveBeenCalledWith(customTemplate);

    await act(async () => {
      deleteItem!.click();
    });
    expect(onDeleteRequest).toHaveBeenCalledWith("custom_reminder");
  });
});
