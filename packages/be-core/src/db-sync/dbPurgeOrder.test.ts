import { describe, expect, it } from "vitest";
import { planTenantTableDeletes, type TenantPurgeForeignKey } from "./dbPurgeOrder.js";

function fk(
  childTable: string,
  parentTable: string,
  childColumns: string[],
): TenantPurgeForeignKey {
  return { childTable, parentTable, childColumns };
}

describe("planTenantTableDeletes", () => {
  it("given a child->parent chain, orders referencing tables before the tables they reference", () => {
    // Arrange
    const tables = ["faculty_employments", "faculty_assignments", "faculty", "contacts"];
    const foreignKeys = [
      fk("faculty", "faculty_employments", ["workspace_subdomain", "id"]),
      fk("faculty_assignments", "faculty", ["workspace_subdomain", "faculty_id"]),
    ];

    // Act
    const plan = planTenantTableDeletes(tables, foreignKeys, "workspace_subdomain");

    // Assert
    expect(plan.orderedTables).toEqual([
      "faculty_assignments",
      "faculty",
      "faculty_employments",
      "contacts",
    ]);
    expect(plan.selfReferenceColumns.size).toBe(0);
  });

  it("given a self-referencing designation, reports the nullable parent column for clearing", () => {
    // Arrange
    const tables = ["faculty_departments", "faculty_designations"];
    const foreignKeys = [
      fk("faculty_designations", "faculty_departments", ["workspace_subdomain", "department_id"]),
      fk("faculty_designations", "faculty_designations", [
        "workspace_subdomain",
        "parent_designation_id",
      ]),
      fk("faculty_departments", "faculty_departments", ["workspace_subdomain", "parent_id"]),
    ];

    // Act
    const plan = planTenantTableDeletes(tables, foreignKeys, "workspace_subdomain");

    // Assert
    expect(plan.orderedTables).toEqual(["faculty_designations", "faculty_departments"]);
    expect(plan.selfReferenceColumns.get("faculty_designations")).toEqual([
      "parent_designation_id",
    ]);
    expect(plan.selfReferenceColumns.get("faculty_departments")).toEqual(["parent_id"]);
  });

  it("deduplicates multiple foreign keys between the same pair and ignores external tables", () => {
    // Arrange
    const tables = ["accounting_posting_rules", "accounting_accounts", "contacts"];
    const foreignKeys = [
      fk("accounting_posting_rules", "accounting_accounts", ["workspace_subdomain", "bank_id"]),
      fk("accounting_posting_rules", "accounting_accounts", ["workspace_subdomain", "cash_id"]),
      fk("accounting_posting_rules", "platform_accounts", ["account_id"]),
      fk("contacts", "platform_countries", ["country_id"]),
    ];

    // Act
    const plan = planTenantTableDeletes(tables, foreignKeys, "workspace_subdomain");

    // Assert
    expect(plan.orderedTables).toEqual([
      "accounting_posting_rules",
      "accounting_accounts",
      "contacts",
    ]);
  });

  it("rejects a foreign-key cycle instead of issuing a delete order that will fail", () => {
    // Arrange
    const tables = ["a", "b"];
    const foreignKeys = [
      fk("a", "b", ["workspace_subdomain", "b_id"]),
      fk("b", "a", ["workspace_subdomain", "a_id"]),
    ];

    // Act / Assert
    expect(() => planTenantTableDeletes(tables, foreignKeys, "workspace_subdomain")).toThrow(
      /foreign-key cycle/,
    );
  });
});
