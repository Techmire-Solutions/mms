import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCustomReportBuilderState } from "./useCustomReportBuilderState";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const mockUseContactsContractList = vi.fn();
const mockApiContactsList = vi.fn();

vi.mock("../../host/collections", () => ({
  useContactsContractList: (...args: unknown[]) => mockUseContactsContractList(...args),
  useStudentsContractList: () => ({ data: undefined }),
  useSessionsCollection: () => [],
  useFinanceInvoicesPaginated: () => ({ data: { invoices: [] } }),
  useAttendanceRecordsCollection: () => [],
  useHasanatDistributionsCollection: () => [],
  useExaminationsResultsCollection: () => [],
}));

vi.mock("@mms/fe-core/api/tsRest", () => ({
  apiContract: {
    contacts: {
      list: (...args: unknown[]) => mockApiContactsList(...args),
    },
    students: {
      list: vi.fn(),
    },
  },
}));

vi.mock("../../host/usePermissions", () => ({
  usePermissions: () => ({ role: "admin" }),
}));

vi.mock("../../host/useCurrency", () => ({
  useFinanceCurrency: () => ({ activeCurrency: { code: "PKR" } }),
}));

vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("useCustomReportBuilderState — full contact count loading", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockUseContactsContractList.mockReset();
    mockApiContactsList.mockReset();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("loads all 64 contacts instead of truncating at defaultPageSize (50)", async () => {
    const all64 = Array.from({ length: 64 }, (_, index) => ({
      id: `c-${index + 1}`,
      firstName: `Contact ${index + 1}`,
      name: `Contact ${index + 1}`,
    }));
    mockUseContactsContractList.mockImplementation((query: { limit?: number }) => ({
      data: {
        status: 200,
        body: {
          contacts: all64.slice(0, query.limit ?? 50),
          total: 64,
          page: 1,
          limit: query.limit ?? 50,
          hasMore: (query.limit ?? 50) < 64,
        },
      },
    }));

    let latest!: ReturnType<typeof useCustomReportBuilderState>;
    function Harness() {
      latest = useCustomReportBuilderState("contacts");
      return null;
    }

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness />
        </QueryClientProvider>,
      );
    });

    expect(mockUseContactsContractList).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 100 }),
      true,
    );
    expect(latest.previewData).toHaveLength(64);
  });

  it("fetches remaining pages automatically when total contacts exceed 100 (e.g. 164 contacts)", async () => {
    const all164 = Array.from({ length: 164 }, (_, index) => ({
      id: `c-${index + 1}`,
      firstName: `Contact ${index + 1}`,
      name: `Contact ${index + 1}`,
    }));
    mockUseContactsContractList.mockReturnValue({
      data: {
        status: 200,
        body: {
          contacts: all164.slice(0, 100),
          total: 164,
          page: 1,
          limit: 100,
          hasMore: true,
        },
      },
    });
    mockApiContactsList.mockResolvedValueOnce({
      status: 200,
      body: {
        contacts: all164.slice(100, 164),
        total: 164,
        page: 2,
        limit: 100,
        hasMore: false,
      },
    });

    let latest!: ReturnType<typeof useCustomReportBuilderState>;
    function Harness() {
      latest = useCustomReportBuilderState("contacts");
      return null;
    }

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness />
        </QueryClientProvider>,
      );
    });
    for (let attempt = 0; attempt < 20 && latest.previewData.length < 164; attempt += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }

    expect(mockApiContactsList).toHaveBeenCalledWith({ query: { page: 2, limit: 100 } });
    expect(latest.previewData).toHaveLength(164);
  });
});
