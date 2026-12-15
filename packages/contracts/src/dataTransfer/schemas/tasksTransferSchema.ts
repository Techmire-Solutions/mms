/**
 * @file tasksTransferSchema.ts
 * @description Standardized, DRY and symmetric SSOT data transfer schema for Tasks.
 */

import { z } from "zod";
import {
  createModuleTransferSchema,
  registerModuleTransferSchema,
  type ModuleTransferSchema,
} from "../index.js";

const taskText = (max: number) => z.string().trim().max(max);

export interface TaskTransferEntity {
  title: string;
  assignee?: string;
  priority?: string;
  status?: string;
  dueDate?: string;
  description?: string;
  notes?: string;
}

export const tasksTransferSchema: ModuleTransferSchema<TaskTransferEntity> =
  createModuleTransferSchema<TaskTransferEntity>({
    moduleId: "tasks",
    entityNounPlural: "tasks",
    defaultFilename: "tasks.csv",
    fields: [
      {
        key: "title",
        label: "Task Title",
        aliases: ["task", "Title", "Subject"],
        required: true,
        sample: "Prepare Term 1 Exam Schedule",
        extract: (t) => t.title || "",
        validate: taskText(200),
      },
      {
        key: "assignee",
        label: "Assigned User",
        aliases: ["assigned_to", "Owner", "User"],
        sample: "Shaykh Ahmad",
        extract: (t) => t.assignee || "",
        validate: taskText(200),
      },
      {
        key: "priority",
        label: "Priority",
        aliases: ["Urgency", "Level"],
        sample: "high",
        extract: (t) => t.priority || "medium",
        validate: taskText(50),
      },
      {
        key: "status",
        label: "Status",
        aliases: ["task_status", "State"],
        sample: "in_progress",
        extract: (t) => t.status || "todo",
        validate: taskText(50),
      },
      {
        key: "dueDate",
        label: "Due Date",
        aliases: ["due_date", "Deadline"],
        sample: "2024-10-15",
        extract: (t) => t.dueDate || "",
        validate: taskText(50),
      },
      {
        key: "description",
        label: "Description",
        aliases: ["details", "Summary"],
        sample: "Coordinate with department heads and publish by Monday",
        extract: (t) => t.description || "",
        validate: taskText(2000),
      },
      {
        key: "notes",
        label: "Notes / Comments",
        aliases: ["remarks"],
        sample: "Pending room availability confirmation",
        extract: (t) => t.notes || "",
        validate: taskText(2000),
      },
    ],
  });

registerModuleTransferSchema(tasksTransferSchema);
