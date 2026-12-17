import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_CONTACT_PREFERENCES,
  type Contact,
  type ContactsDuplicatePairsPageResult,
} from "@mms/contracts";
import { CONTACTS_DUPLICATES_QUERY_KEY, CONTACTS_METRICS_QUERY_KEY } from "./contactsQueryKeys.js";
import { useDuplicateDetectionState } from "./useDuplicateDetectionState.js";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const mockGetDuplicates = vi.fn();
const mockDismissPair = vi.fn();
const mockApiJson = vi.fn();
const queryState = {
  data: undefined as { body?: ContactsDuplicatePairsPageResult } | undefined,
  isLoading: false,
  isFetching: false,
  isError: false,
  isSuccess: true,
  refetch: vi.fn(),
  lastParams: undefined as { page?: number; limit?: number } | undefined,
};

vi.mock("@mms/fe-core/api/tsRest", () => ({
  apiContract: {
    contacts: {
      getDuplicates: (...args: unknown[]) => mockGetDuplicates(...args),
      dismissDuplicatePair: (...args: unknown[]) => mockDismissPair(...args),
    },
  },
}));
vi.mock("@mms/fe-core/api/client", () => ({
  apiJson: (...args: unknown[]) => mockApiJson(...args),
}));
vi.mock("@mms/mod-contacts/frontend/tenant/components/ContactConfigContext", () => ({
  useContactConfig: () => ({ prefs: DEFAULT_CONTACT_PREFERENCES, fieldConfigVersion: 1 }),
}));
vi.mock("@mms/fe-core/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@mms/fe-core/notify", () => ({
  notify: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock("@mms/fe-core/reporting/clientErrorReporting", () => ({
  reportClientError: vi.fn(),
}));
vi.mock("./useContactsAnalyticsQueries.js", () => ({
  useContactsDuplicatePairs: (params: { page?: number; limit?: number }) => {
    queryState.lastParams = params;
    return queryState;
  },
}));

const makeContact = (id: string, name: string): Contact =>
  ({ id, firstName: name, name, updatedAt: "2026-01-01T00:00:00.000Z" }) as Contact;

const makeRawPair = (id: string, idA: string, idB: string, confidence = 95) => ({
  id,
  confidence,
  reasonKey: "name" as const,
  contacts: [makeContact(idA, `Name ${idA}`), makeContact(idB, `Name ${idB}`)] as [
    Contact,
    Contact,
  ],
});

describe("useDuplicateDetectionState live counting", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockGetDuplicates.mockReset();
    mockDismissPair.mockReset().mockResolvedValue({ status: 200, body: { success: true } });
    mockApiJson.mockReset();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("loads 100 pairs per page so 51-pair workspaces load in one shot and updates modal + metrics counts live per merged pair", async () => {
    const initialPairs = [makeRawPair("p1", "c1", "c2", 95), makeRawPair("p2", "c3", "c4", 80)];
    queryState.data = {
      body: {
        pairs: initialPairs,
        total: 51,
        page: 1,
        limit: 100,
        hasMore: true,
        tierCounts: { all: 51, high: 26, medium: 25, low: 0 },
      },
    };
    queryClient.setQueryData(CONTACTS_METRICS_QUERY_KEY, {
      total: 114,
      duplicatePairCount: 51,
    });

    let resolveReload!: (value: unknown) => void;
    mockGetDuplicates.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveReload = resolve;
        }),
    );

    const onMerge = vi.fn(async (keepId: string | number) => makeContact(String(keepId), "Merged"));

    let latest!: ReturnType<typeof useDuplicateDetectionState>;
    function Harness() {
      latest = useDuplicateDetectionState({ onMerge });
      return null;
    }

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness />
        </QueryClientProvider>,
      );
    });

    // Requests 100 pairs per page (not 50) and exposes server-wide tierCounts immediately
    expect(queryState.lastParams?.limit).toBe(100);
    expect(latest.totalPairs).toBe(51);
    expect(latest.tierCounts).toEqual({ all: 51, high: 26, medium: 25, low: 0 });

    // Trigger single merge on p1 (high confidence) — BEFORE reload finishes, live counts must already drop!
    await act(async () => {
      latest.setMerging(latest.activePairs[0]!);
    });

    let mergePromise!: Promise<void>;
    await act(async () => {
      mergePromise = latest.handleMergeConfirm();
      await Promise.resolve();
    });

    expect(latest.totalMerged).toBe(1);
    expect(latest.mergedIntoCount).toBe(1);
    expect(latest.totalPairs).toBe(50);
    expect(latest.tierCounts).toEqual({ all: 50, high: 25, medium: 25, low: 0 });
    expect(queryClient.getQueryData(CONTACTS_METRICS_QUERY_KEY)).toEqual({
      total: 113,
      duplicatePairCount: 50,
    });

    // Finish reload and verify React Query duplicates cache is synced too
    await act(async () => {
      resolveReload({
        body: {
          pairs: [makeRawPair("p2", "c3", "c4", 80)],
          total: 50,
          page: 1,
          limit: 100,
          hasMore: false,
          tierCounts: { all: 50, high: 25, medium: 25, low: 0 },
        },
      });
      await mergePromise;
    });

    expect(queryClient.getQueryData([...CONTACTS_DUPLICATES_QUERY_KEY, 1, 100])).toBeDefined();
  });

  it("ticks totalMerged, totalPairs, tierCounts, and metrics cache live per pair during batch merge and cleans sibling pairs on contact delete", async () => {
    const initialPairs = [
      makeRawPair("p1", "c1", "c2", 95),
      makeRawPair("p2", "c3", "c4", 80),
      makeRawPair("p3", "c3", "c5", 80),
    ];
    queryState.data = {
      body: {
        pairs: initialPairs,
        total: 3,
        page: 1,
        limit: 100,
        hasMore: false,
        tierCounts: { all: 3, high: 1, medium: 2, low: 0 },
      },
    };
    queryClient.setQueryData(CONTACTS_METRICS_QUERY_KEY, {
      total: 50,
      duplicatePairCount: 3,
    });

    let resolveSecondMerge!: (value: Contact) => void;
    const onMerge = vi
      .fn()
      .mockImplementationOnce(async (keepId: string | number) =>
        makeContact(String(keepId), "Merged 1"),
      )
      .mockImplementationOnce(
        () =>
          new Promise<Contact>((resolve) => {
            resolveSecondMerge = resolve;
          }),
      );
    mockGetDuplicates.mockResolvedValue({
      body: {
        pairs: [makeRawPair("p2", "c3", "c4", 80), makeRawPair("p3", "c3", "c5", 80)],
        total: 2,
        page: 1,
        limit: 100,
        hasMore: false,
      },
    });

    let latest!: ReturnType<typeof useDuplicateDetectionState>;
    function Harness() {
      latest = useDuplicateDetectionState({ onMerge });
      return null;
    }

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness />
        </QueryClientProvider>,
      );
    });

    // Start batch merge high-confidence / all: pause on 2nd pair to assert mid-batch live count!
    let batchPromise!: Promise<void>;
    await act(async () => {
      batchPromise = latest.handleMergeAll();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(latest.totalMerged).toBe(1);
    expect(latest.totalPairs).toBe(2);
    expect(latest.tierCounts).toEqual({ all: 2, high: 0, medium: 2, low: 0 });
    expect(queryClient.getQueryData(CONTACTS_METRICS_QUERY_KEY)).toEqual({
      total: 49,
      duplicatePairCount: 2,
    });

    mockGetDuplicates.mockResolvedValue({
      body: { pairs: [], total: 0, page: 1, limit: 100, hasMore: false },
    });
    onMerge.mockImplementationOnce(async (keepId: string | number) =>
      makeContact(String(keepId), "Merged 3"),
    );

    await act(async () => {
      resolveSecondMerge(makeContact("c3", "Merged 2"));
      await batchPromise;
    });

    expect(latest.totalMerged).toBe(3);
    expect(latest.totalPairs).toBe(0);
    expect(latest.tierCounts).toEqual({ all: 0, high: 0, medium: 0, low: 0 });

    // Also verify handleContactDeleted immediately drops all pairs referencing deleted contact
    mockGetDuplicates.mockResolvedValueOnce({
      body: {
        pairs: [makeRawPair("p2", "c3", "c4", 80), makeRawPair("p3", "c3", "c5", 80)],
        total: 2,
        page: 1,
        limit: 100,
        hasMore: false,
      },
    });
    await act(async () => {
      await latest.handleContactDeleted("p2");
    });
    expect(latest.loadedPairsCount).toBe(2);

    mockGetDuplicates.mockResolvedValueOnce({
      body: { pairs: [], total: 0, page: 1, limit: 100, hasMore: false },
    });
    await act(async () => {
      await latest.handleContactDeleted("p2", "c3");
    });
    expect(latest.loadedPairsCount).toBe(0);
    expect(latest.totalPairs).toBe(0);
  });
});
