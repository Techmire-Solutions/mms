import { describe, expect, it } from "vitest";
import { buildExaminationExamWorkColumnRegistry } from "./moduleColumnExamQbRegistries.js";

const labels = {
  name: "Exam",
  subject: "Subject",
  date: "Date",
  duration: "Duration",
  status: "Status",
  totalMarks: "Total Marks",
  passingMarks: "Passing Marks",
  classes: "Classes",
  description: "Description",
};

describe("examination exam default columns", () => {
  it("opens new layouts with the essential columns and keeps classes visible", () => {
    const registry = buildExaminationExamWorkColumnRegistry(labels);
    const enabled = registry.filter((column) => column.enabled).map((column) => column.key);

    expect(enabled).toEqual(["name", "subject", "date", "status", "totalMarks", "classes"]);
    expect(registry.find((column) => column.key === "classes")).toMatchObject({
      enabled: true,
      width: 180,
    });
    expect(registry.find((column) => column.key === "duration")?.enabled).toBe(false);
    expect(registry.find((column) => column.key === "passingMarks")?.enabled).toBe(false);
  });
});
