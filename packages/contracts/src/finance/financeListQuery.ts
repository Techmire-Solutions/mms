import type { Invoice, Payment } from "./financeModuleManifest.js";
import { INVOICE_STATUSES, type InvoiceStatus } from "./financeInvoiceTypes.js";
import { LIST_PAGE_MAX_LIMIT } from "../core/apiSchemas.js";
import { paginateArray } from "../core/utils.js";

/** Query accepted by finance invoice and payment list endpoints. */
export interface FinanceListQuery {
  page?: number;
  limit?: number;
  search?: string;
  sortField?: string;
  sortDir?: "asc" | "desc" | "";
  includeDeleted?: boolean;
  /** Invoices only: comma-separated statuses, e.g. `pending,partial,overdue`. */
  status?: string;
  /** Invoices only: a single student's invoices. */
  studentId?: string;
}

/**
 * Reads the `status` filter. `null` means no filter was asked for; an empty list means the
 * filter names no known status, so nothing should match.
 */
export function parseInvoiceStatusFilter(status?: string): InvoiceStatus[] | null {
  const requested = status?.trim();
  if (!requested) return null;
  const names = new Set(requested.split(",").map((name) => name.trim()));
  return INVOICE_STATUSES.filter((known) => names.has(known));
}

/** Paginated finance invoice response. */
export interface FinanceInvoicesListPageResult {
  invoices: Invoice[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

/** Paginated finance payment response. */
export interface FinancePaymentsListPageResult {
  payments: Payment[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

function sortRows<T>(rows: T[], query: FinanceListQuery): T[] {
  const sortField = query.sortField?.trim();
  if (!sortField) return rows;
  const direction = query.sortDir === "desc" ? -1 : 1;
  return [...rows].sort((left, right) => {
    const leftValue = (left as Record<string, unknown>)[sortField];
    const rightValue = (right as Record<string, unknown>)[sortField];
    if (typeof leftValue === "number" || typeof rightValue === "number") {
      return (Number(leftValue ?? 0) - Number(rightValue ?? 0)) * direction;
    }
    return String(leftValue ?? "").localeCompare(String(rightValue ?? "")) * direction;
  });
}

/** Filters and paginates finance invoices. */
export function paginateFinanceInvoices(
  invoices: Invoice[],
  query: FinanceListQuery,
): FinanceInvoicesListPageResult {
  const search = query.search?.trim().toLowerCase();
  const statuses = parseInvoiceStatusFilter(query.status);
  const studentId = query.studentId?.trim();
  const scoped = invoices.filter(
    (invoice) =>
      (!statuses || statuses.includes(invoice.status)) &&
      (!studentId || invoice.studentId === studentId),
  );
  const filtered = search
    ? scoped.filter((invoice) =>
        [invoice.id, invoice.studentName, invoice.studentId, invoice.class, invoice.session].some(
          (value) => value.toLowerCase().includes(search),
        ),
      )
    : scoped;
  const result = paginateArray(
    sortRows(filtered, query),
    query.page ?? 1,
    query.limit ?? 10,
    LIST_PAGE_MAX_LIMIT,
  );
  return {
    invoices: result.items,
    total: result.total,
    page: result.page,
    limit: result.limit,
    hasMore: result.hasMore,
  };
}

/** Filters and paginates finance payments. */
export function paginateFinancePayments(
  payments: Payment[],
  query: FinanceListQuery,
): FinancePaymentsListPageResult {
  const search = query.search?.trim().toLowerCase();
  const filtered = search
    ? payments.filter((payment) =>
        [
          payment.id,
          payment.invoiceId,
          payment.studentId,
          payment.studentName,
          payment.method,
          payment.note,
        ].some((value) =>
          String(value ?? "")
            .toLowerCase()
            .includes(search),
        ),
      )
    : payments;
  const result = paginateArray(
    sortRows(filtered, query),
    query.page ?? 1,
    query.limit ?? 10,
    LIST_PAGE_MAX_LIMIT,
  );
  return {
    payments: result.items,
    total: result.total,
    page: result.page,
    limit: result.limit,
    hasMore: result.hasMore,
  };
}
