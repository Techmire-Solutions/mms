import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DEFAULT_CONTACT_PREFERENCES, type Contact } from "@mms/contracts";
import { DuplicateDetectionModal } from "./DuplicateDetectionModal.js";

vi.mock("@mms/fe-core/components/Modal", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  Modal: ({
    open,
    title,
    subtitle,
    children,
  }: {
    open: boolean;
    title: string;
    subtitle?: string;
    children: React.ReactNode;
  }) =>
    open ? (
      <div data-testid="modal">
        <h2>{title}</h2>
        {subtitle && <p data-testid="modal-subtitle">{subtitle}</p>}
        <div>{children}</div>
      </div>
    ) : null,
}));

vi.mock("@mms/fe-core/i18n", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  useTranslation: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (!params) return key;
      const suffix = Object.entries(params)
        .map(([k, v]) => `${k}=${v}`)
        .join(",");
      return `${key}[${suffix}]`;
    },
  }),
}));

describe("DuplicateDetectionModal Component", () => {
  it("renders modal header, search input, and filter tabs", () => {
    const html = renderToStaticMarkup(
      <DuplicateDetectionModal
        prefs={DEFAULT_CONTACT_PREFERENCES}
        pairsLoading={false}
        pairsFetching={false}
        pairsError={false}
        hasMore={false}
        activePairs={[]}
        totalPairs={0}
        tierCounts={{ all: 0, high: 0, medium: 0, low: 0 }}
        searchQuery=""
        setSearchQuery={vi.fn()}
        tierFilter="all"
        setTierFilter={vi.fn()}
        keepIndex={{}}
        totalMerged={0}
        mergedIntoCount={0}
        canWrite={true}
        onClose={vi.fn()}
        onMergePair={vi.fn()}
        onDismiss={vi.fn()}
        onSelectKeep={vi.fn()}
        onLoadMore={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(html).toContain("contacts.duplicates.title");
    expect(html).toContain("contacts.duplicates.filterAll");
    expect(html).toContain("contacts.duplicates.allResolved");
  });

  it("renders batch merge action when highConfidenceCount > 0 and canWrite is true", () => {
    const html = renderToStaticMarkup(
      <DuplicateDetectionModal
        prefs={DEFAULT_CONTACT_PREFERENCES}
        pairsLoading={false}
        pairsFetching={false}
        pairsError={false}
        hasMore={false}
        activePairs={[]}
        totalPairs={2}
        tierCounts={{ all: 2, high: 2, medium: 0, low: 0 }}
        searchQuery=""
        setSearchQuery={vi.fn()}
        tierFilter="all"
        setTierFilter={vi.fn()}
        keepIndex={{}}
        totalMerged={0}
        mergedIntoCount={0}
        canWrite={true}
        highConfidenceCount={2}
        batchMerging={false}
        batchConfirmOpen={false}
        setBatchConfirmOpen={vi.fn()}
        onBatchMergeConfirm={vi.fn()}
        onClose={vi.fn()}
        onMergePair={vi.fn()}
        onDismiss={vi.fn()}
        onSelectKeep={vi.fn()}
        onLoadMore={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(html).toContain("contacts.duplicates.batchMergeHigh");
  });

  it("renders Merge All button when activePairs is non-empty and onMergeAllConfirm is provided", () => {
    const html = renderToStaticMarkup(
      <DuplicateDetectionModal
        prefs={DEFAULT_CONTACT_PREFERENCES}
        pairsLoading={false}
        pairsFetching={false}
        pairsError={false}
        hasMore={false}
        activePairs={[duplicatePair(1), duplicatePair(2)]}
        totalPairs={2}
        tierCounts={{ all: 2, high: 0, medium: 2, low: 0 }}
        searchQuery=""
        setSearchQuery={vi.fn()}
        tierFilter="all"
        setTierFilter={vi.fn()}
        keepIndex={{}}
        totalMerged={0}
        mergedIntoCount={0}
        canWrite={true}
        mergeAllMerging={false}
        mergeAllConfirmOpen={false}
        setMergeAllConfirmOpen={vi.fn()}
        onMergeAllConfirm={vi.fn()}
        onClose={vi.fn()}
        onMergePair={vi.fn()}
        onDismiss={vi.fn()}
        onSelectKeep={vi.fn()}
        onLoadMore={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(html).toContain("contacts.duplicates.mergeAll[count=2]");
  });

  it("distinguishes 73 total vs 50 loaded with Load remaining (23) and Merge Loaded (50) when partially loaded", () => {
    const fiftyPairs = Array.from({ length: 50 }, (_, index) => duplicatePair(index));
    const html = renderToStaticMarkup(
      <DuplicateDetectionModal
        prefs={DEFAULT_CONTACT_PREFERENCES}
        pairsLoading={false}
        pairsFetching={false}
        pairsError={false}
        hasMore={true}
        loadedPairsCount={50}
        activePairs={fiftyPairs}
        totalPairs={73}
        tierCounts={{ all: 50, high: 0, medium: 50, low: 0 }}
        searchQuery=""
        setSearchQuery={vi.fn()}
        tierFilter="all"
        setTierFilter={vi.fn()}
        keepIndex={{}}
        totalMerged={0}
        mergedIntoCount={0}
        canWrite={true}
        mergeAllMerging={false}
        mergeAllConfirmOpen={false}
        setMergeAllConfirmOpen={vi.fn()}
        onMergeAllConfirm={vi.fn()}
        onClose={vi.fn()}
        onMergePair={vi.fn()}
        onDismiss={vi.fn()}
        onSelectKeep={vi.fn()}
        onLoadMore={vi.fn()}
        onLoadAll={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(html).toContain("contacts.duplicates.potentialFoundLoaded[total=73,loaded=50]");
    expect(html).toContain('data-testid="duplicate-partial-load-banner"');
    expect(html).toContain("contacts.duplicates.showingLoadedSummary[loaded=50,total=73]");
    expect(html).toContain("contacts.duplicates.loadRemaining[count=23]");
    expect(html).toContain("contacts.duplicates.mergeLoaded[count=50]");
    expect(html).not.toContain("contacts.duplicates.mergeAll[count=50]");
  });

  it("switches to Merge All (73) and hides partial-load banner once all 73 pairs are loaded", () => {
    const all73Pairs = Array.from({ length: 73 }, (_, index) => duplicatePair(index));
    const html = renderToStaticMarkup(
      <DuplicateDetectionModal
        prefs={DEFAULT_CONTACT_PREFERENCES}
        pairsLoading={false}
        pairsFetching={false}
        pairsError={false}
        hasMore={false}
        loadedPairsCount={73}
        activePairs={all73Pairs}
        totalPairs={73}
        tierCounts={{ all: 73, high: 0, medium: 73, low: 0 }}
        searchQuery=""
        setSearchQuery={vi.fn()}
        tierFilter="all"
        setTierFilter={vi.fn()}
        keepIndex={{}}
        totalMerged={0}
        mergedIntoCount={0}
        canWrite={true}
        mergeAllMerging={false}
        mergeAllConfirmOpen={false}
        setMergeAllConfirmOpen={vi.fn()}
        onMergeAllConfirm={vi.fn()}
        onClose={vi.fn()}
        onMergePair={vi.fn()}
        onDismiss={vi.fn()}
        onSelectKeep={vi.fn()}
        onLoadMore={vi.fn()}
        onLoadAll={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(html).toContain("contacts.duplicates.potentialFound[count=73]");
    expect(html).not.toContain('data-testid="duplicate-partial-load-banner"');
    expect(html).toContain("contacts.duplicates.mergeAll[count=73]");
  });
});

function duplicatePair(index: number) {
  const contact = (id: string): Contact =>
    ({ id, name: `Contact ${id}`, phones: [], emails: [] }) as unknown as Contact;
  return {
    id: `pair-${index}`,
    confidence: 98,
    reason: "same phone",
    contacts: [contact(`a-${index}`), contact(`b-${index}`)] as [Contact, Contact],
  };
}

function renderPairs(count: number): string {
  return renderToStaticMarkup(
    <DuplicateDetectionModal
      prefs={DEFAULT_CONTACT_PREFERENCES}
      pairsLoading={false}
      pairsFetching={false}
      pairsError={false}
      hasMore={false}
      activePairs={Array.from({ length: count }, (_, index) => duplicatePair(index))}
      totalPairs={count}
      tierCounts={{ all: count, high: count, medium: 0, low: 0 }}
      searchQuery=""
      setSearchQuery={vi.fn()}
      tierFilter="all"
      setTierFilter={vi.fn()}
      keepIndex={{}}
      totalMerged={0}
      mergedIntoCount={0}
      canWrite={true}
      onClose={vi.fn()}
      onMergePair={vi.fn()}
      onDismiss={vi.fn()}
      onSelectKeep={vi.fn()}
      onLoadMore={vi.fn()}
      onRetry={vi.fn()}
    />,
  );
}

function renderedPairCount(html: string): number {
  return (html.match(/data-pair-id=/g) ?? []).length;
}

describe("DuplicateDetectionModal pair-list virtualization", () => {
  it("renders every pair below the threshold", () => {
    const html = renderPairs(10);

    expect(renderedPairCount(html)).toBe(10);
    expect(html).not.toContain('data-testid="duplicate-pairs-virtual-window"');
  });

  it("swaps to the virtual window above the threshold instead of mounting 60 cards", () => {
    const html = renderPairs(60);

    expect(html).toContain('data-testid="duplicate-pairs-virtual-window"');
    expect(renderedPairCount(html)).toBeLessThan(60);
  });
});
