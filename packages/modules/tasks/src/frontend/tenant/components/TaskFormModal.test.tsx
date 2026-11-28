import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TaskFormModal } from "./TaskFormModal";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("../hooks/tasksCollection", () => ({
  useEligibleTaskAssignees: () => ({
    data: [
      {
        facultyId: "fac-1",
        name: "Ustadh Zaid",
        userId: "usr-1",
        isSelf: false,
      },
    ],
    isLoading: false,
  }),
  useTasks: () => ({
    data: { tasks: [{ id: "parent-1", title: "Parent task" }], total: 1 },
    isLoading: false,
  }),
}));

/** The modal portals to <body> through Radix, so render into the DOM. */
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
  document.body.innerHTML = "";
});

async function renderHtml(node: React.ReactNode): Promise<string> {
  await act(async () => root.render(node));
  // innerHTML (not textContent) so controlled input values are included.
  return document.body.innerHTML;
}

describe("TaskFormModal", () => {
  it("renders nothing when closed", async () => {
    const html = await renderHtml(
      <TaskFormModal open={false} onClose={() => {}} onSave={async () => {}} />,
    );
    expect(html).not.toContain("tasks.create");
    expect(document.body.textContent).toBe("");
  });

  it("renders form elements when open", async () => {
    const html = await renderHtml(
      <TaskFormModal open={true} onClose={() => {}} onSave={async () => {}} />,
    );
    expect(html).toContain("tasks.create");
    expect(html).toContain("tasks.title");
    expect(html).toContain("tasks.startDate");
    expect(html).toContain("tasks.parentTask");
    expect(html).toContain("Ustadh Zaid");
  });

  it("renders edit mode with initial data", async () => {
    const html = await renderHtml(
      <TaskFormModal
        open={true}
        onClose={() => {}}
        onSave={async () => {}}
        initialData={{
          id: "t-1",
          workspaceSubdomain: "demo",
          title: "Existing Task",
          status: "in_progress",
          priority: "high",
          assignees: [],
        }}
      />,
    );
    expect(html).toContain("tasks.edit");
    expect(html).toContain("Existing Task");
  });
});
