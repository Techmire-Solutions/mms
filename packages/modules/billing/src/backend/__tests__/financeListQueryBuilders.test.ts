import { describe, expect, it } from "vitest";
import { and } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import type { FinanceListQuery } from "@mms/contracts";
import { buildInvoiceListConditions } from "../repository/db/financeListQueryBuilders.js";

function render(query: FinanceListQuery) {
  const where = and(...buildInvoiceListConditions("demo", query));
  if (!where) throw new Error("expected conditions");
  return new PgDialect().sqlToQuery(where);
}

describe("buildInvoiceListConditions", () => {
  it("given no filters, should keep only the tenant and live-row conditions", () => {
    const query = render({});

    expect(query.params).toEqual(["demo"]);
    expect(query.sql).toContain('"deleted_at" is null');
  });

  it("given a status list, should return invoices in any of those statuses", () => {
    const query = render({ status: "pending, partial,overdue" });

    expect(query.sql).toMatch(/"status" in \(\$2, \$3, \$4\)/);
    expect(query.params).toEqual(["demo", "pending", "overdue", "partial"]);
  });

  it("given only unknown statuses, should match nothing instead of dropping the filter", () => {
    const query = render({ status: "nonsense" });

    expect(query.sql).toContain("false");
    expect(query.params).toEqual(["demo"]);
  });

  it("given a student, should stay inside the tenant and that student", () => {
    const query = render({ studentId: " s-1 " });

    expect(query.sql).toMatch(/"student_id" = \$2/);
    expect(query.params).toEqual(["demo", "s-1"]);
  });
});
