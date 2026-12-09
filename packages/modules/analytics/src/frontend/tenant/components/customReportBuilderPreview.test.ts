import { describe, expect, it } from "vitest";
import {
  buildCustomReportPreviewRows,
  type PreviewCollections,
} from "./customReportBuilderPreview";
import { toCamelCase } from "./customReportBuilderExtractor";

describe("customReportBuilderPreview", () => {
  it("converts field names to camelCase", () => {
    expect(toCamelCase("Student Name")).toBe("studentName");
    expect(toCamelCase("Registration Date")).toBe("registrationDate");
    expect(toCamelCase("Fee Amount")).toBe("feeAmount");
  });

  const mockCollections: PreviewCollections = {
    contacts: [],
    students: [
      { id: "1", name: "Ali Raza", status: "active", class: "Grade 1" },
      { id: "2", name: "Fatima Zahra", status: "active", class: "Grade 2" },
      { id: "3", name: "Zainab Noor", status: "inactive", class: "Grade 1" },
    ],
    sessions: [],
    financial: [],
    attendance: [],
    hasanat: [],
    academic: [],
  };

  it("builds flat preview rows without grouping", () => {
    const rows = buildCustomReportPreviewRows({
      source: "students",
      selectedFields: ["Name", "Status", "Class"],
      aggregate: "None",
      groupBy: "",
      collections: mockCollections,
      currencyCode: "USD",
      translate: (key: any) => key,
      resolveFieldLabel: (f: any) => f,
    });

    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({ Name: "Ali Raza", Status: "active", Class: "Grade 1" });
    expect(rows[1]).toEqual({ Name: "Fatima Zahra", Status: "active", Class: "Grade 2" });
  });

  it("aggregates rows with Count by Class", () => {
    const rows = buildCustomReportPreviewRows({
      source: "students",
      selectedFields: ["Class", "Name"],
      aggregate: "Count",
      groupBy: "Class",
      collections: mockCollections,
      currencyCode: "USD",
      translate: (key: any) => key,
      resolveFieldLabel: (f: any) => f,
    });

    expect(rows).toHaveLength(2);
    const grade1 = rows.find((r: any) => r.Class === "Grade 1");
    const grade2 = rows.find((r: any) => r.Class === "Grade 2");
    expect(grade1?.Name).toBe(2);
    expect(grade2?.Name).toBe(1);
  });

  it("retains all rows beyond 20 so report builder count and exports reflect full directory totals", () => {
    const sixtyFourContacts = Array.from({ length: 64 }, (_, index) => ({
      id: `cnt-${index + 1}`,
      name: `Contact ${index + 1}`,
    }));
    const rows = buildCustomReportPreviewRows({
      source: "contacts",
      selectedFields: ["fullName"],
      aggregate: "None",
      groupBy: "",
      collections: { ...mockCollections, contacts: sixtyFourContacts },
      currencyCode: "PKR",
      translate: (key: any) => key,
      resolveFieldLabel: (f: any) => f,
    });

    expect(rows).toHaveLength(64);
    expect(rows[0]).toEqual({ fullName: "Contact 1" });
    expect(rows[63]).toEqual({ fullName: "Contact 64" });
  });
});
