import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { AppTranslationKey, TaskRecord } from "@mms/contracts";
import { buildTasksWorkBatchColumns } from "./tasksWorkBatchColumns";

const task = {
  id: "task-1",
  title: "Schedule the Quran competition rehearsal",
  description: "Seeded for review",
  priority: "high",
  status: "in_progress",
  assignees: [],
} as unknown as TaskRecord;

const t = ((key: AppTranslationKey) => key) as Parameters<typeof buildTasksWorkBatchColumns>[0];

describe("tasksWorkBatchColumns", () => {
  it("truncates long task titles with the full value exposed as a tooltip", () => {
    const columns = buildTasksWorkBatchColumns(t, true, vi.fn(), vi.fn());
    const titleColumn = columns.find((column) => column.id === "title");
    expect(titleColumn).toBeDefined();

    const html = renderToStaticMarkup(<>{titleColumn?.render?.(task, 0)}</>);
    expect(html).toContain('title="Schedule the Quran competition rehearsal"');
    expect(html).toContain("truncate");
    expect(html).toContain("Schedule the Quran competition rehearsal");
  });
});
