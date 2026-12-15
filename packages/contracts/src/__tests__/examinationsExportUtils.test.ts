import { describe, expect, it } from "vitest";
import {
  examinationsTransferSchema,
  type ExaminationTransferEntity,
} from "../dataTransfer/schemas/examinationsTransferSchema.js";

describe("examinations transfer export", () => {
  const sampleExam: ExaminationTransferEntity = {
    title: "Midterm Evaluation 2024",
    subject: "Tajweed Rules",
    examDate: "2024-11-15",
    totalMarks: 100,
    passingMarks: 50,
    className: "Class 5 - A",
    status: "scheduled",
    notes: "Oral evaluation in room 302",
    classIds: ["class-1", "class-2"],
    resultsFinalizedAt: "2026-01-15T10:00:00Z",
  };

  it("exports the manifest projection with its import-required columns", () => {
    const ids = examinationsTransferSchema.exportColumns.map((column) => column.id);
    expect(ids).toContain("title");
    expect(ids).toContain("subject");
    expect(ids).toContain("examDate");
    expect(ids).toContain("totalMarks");
    expect(ids).toContain("passingMarks");
    expect(ids).toContain("status");
    expect(ids).toContain("notes");
    expect(ids).toContain("className");
    expect(ids).toContain("classes");
    expect(ids).toContain("resultsFinalizedAt");
    expect(ids).not.toContain("createdAt");
    expect(ids).not.toContain("updatedAt");
  });

  it("extracts the same entities through the manifest", () => {
    expect(examinationsTransferSchema.extractCell(sampleExam, "title")).toBe(
      "Midterm Evaluation 2024",
    );
    expect(examinationsTransferSchema.extractCell(sampleExam, "examDate")).toBe("2024-11-15");
    expect(examinationsTransferSchema.extractCell(sampleExam, "classes")).toBe("class-1 | class-2");
    expect(examinationsTransferSchema.extractCell(sampleExam, "resultsFinalizedAt")).toBe(
      "2026-01-15T10:00:00Z",
    );
  });
});
