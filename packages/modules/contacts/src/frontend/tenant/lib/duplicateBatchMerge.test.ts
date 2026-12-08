import { describe, expect, it, vi } from "vitest";
import type { Contact } from "@mms/contracts";
import {
  extractMergeErrorMessage,
  fetchDuplicatePairPages,
  remapDuplicatePairsAfterMerge,
  runBatchMerge,
  runBatchMergeRounds,
  type BatchMergePair,
} from "./duplicateBatchMerge.js";

const contact = (id: string, updatedAt = "2026-01-01T00:00:00.000Z"): Contact =>
  ({ id, name: `Syed Arham Raza Zaidi (${id})`, updatedAt }) as Contact;

const pair = (id: string, keep: string, other: string, confidence = 85): BatchMergePair => ({
  id,
  confidence,
  contacts: [contact(keep), contact(other)],
});

describe("runBatchMerge", () => {
  it("keeps merging after one pair fails, reports counts and failure details, and forwards the error", async () => {
    const pairs = [pair("p1", "a", "b"), pair("p2", "c", "d"), pair("p3", "e", "f")];
    const failure = new Error("409 stale version");
    const onMerge = vi
      .fn()
      .mockResolvedValueOnce(contact("a", "2026-01-02T00:00:00.000Z"))
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(contact("e", "2026-01-02T00:00:00.000Z"));
    const onPairError = vi.fn();

    const result = await runBatchMerge(pairs, {}, onMerge, onPairError);

    expect(result).toEqual({
      merged: 2,
      failed: 1,
      skippedAlreadyMerged: 0,
      mergedPairIds: ["p1", "p3"],
      failures: [{ pairId: "p2", message: "409 stale version" }],
    });
    expect(onMerge).toHaveBeenCalledTimes(3);
    expect(onPairError).toHaveBeenCalledWith(failure, pairs[1]);
  });

  it("merges 3+ duplicate contacts cleanly (A<->B, A<->C, B<->C) using refreshed survivor snapshots and pruning transitive pairs", async () => {
    const pairs = [pair("p1", "a", "b"), pair("p2", "a", "c"), pair("p3", "b", "c")];
    const onMerge = vi
      .fn()
      .mockResolvedValueOnce(contact("a", "2026-01-02T00:00:00.000Z"))
      .mockResolvedValueOnce(contact("a", "2026-01-03T00:00:00.000Z"));

    const result = await runBatchMerge(pairs, {}, onMerge);

    expect(result).toEqual({
      merged: 2,
      failed: 0,
      skippedAlreadyMerged: 1,
      mergedPairIds: ["p1", "p2", "p3"],
      failures: [],
    });
    expect(onMerge).toHaveBeenCalledTimes(2);
    expect(onMerge.mock.calls[0]?.[0]).toMatchObject({
      id: "a",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(onMerge.mock.calls[0]?.[1]).toMatchObject({ id: "b" });
    // Second merge receives the refreshed survivor snapshot from the first merge (no 409 conflict).
    expect(onMerge.mock.calls[1]?.[0]).toMatchObject({
      id: "a",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
    expect(onMerge.mock.calls[1]?.[1]).toMatchObject({ id: "c" });
  });

  it("remaps transitive survivors across 4 duplicate contacts in non-adjacent order (A<->B, C<->D, B<->D)", async () => {
    const pairs = [pair("p1", "a", "b"), pair("p2", "c", "d"), pair("p3", "b", "d")];
    const onMerge = vi
      .fn()
      .mockResolvedValueOnce(contact("a", "2026-01-02T00:00:00.000Z"))
      .mockResolvedValueOnce(contact("c", "2026-01-02T00:00:00.000Z"))
      .mockResolvedValueOnce(contact("a", "2026-01-03T00:00:00.000Z"));

    const result = await runBatchMerge(pairs, {}, onMerge);

    expect(result.merged).toBe(3);
    expect(result.failed).toBe(0);
    expect(onMerge.mock.calls[2]?.[0]).toMatchObject({
      id: "a",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
    expect(onMerge.mock.calls[2]?.[1]).toMatchObject({
      id: "c",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
  });

  it("honours the per-pair keep selection", async () => {
    const pairs = [pair("p1", "a", "b")];
    const onMerge = vi.fn().mockResolvedValue(contact("b", "2026-01-02T00:00:00.000Z"));

    await runBatchMerge(pairs, { p1: 1 }, onMerge);

    expect(onMerge.mock.calls[0]?.[0]).toMatchObject({ id: "b" });
    expect(onMerge.mock.calls[0]?.[1]).toMatchObject({ id: "a" });
  });
});

describe("remapDuplicatePairsAfterMerge", () => {
  it("prunes merged pair, remaps stale deleteId references, refreshes survivor updatedAt, and deduplicates pairs", () => {
    const pairs = [pair("p1", "a", "b", 88), pair("p2", "a", "c", 82), pair("p3", "b", "c", 86)];
    const survivor = contact("a", "2026-01-05T00:00:00.000Z");

    const next = remapDuplicatePairsAfterMerge(pairs, "a", "b", survivor);

    expect(next).toHaveLength(1);
    expect(next[0]?.contacts[0]).toMatchObject({ id: "a", updatedAt: "2026-01-05T00:00:00.000Z" });
    expect(next[0]?.contacts[1]).toMatchObject({ id: "c" });
    expect(next[0]?.confidence).toBe(86);
  });
});

describe("fetchDuplicatePairPages", () => {
  it("loads remaining pages (50 loaded + 23 remaining = 73 total) until hasMore is false", async () => {
    const page1Pairs = Array.from({ length: 50 }, (_, i) => pair(`p-${i}`, `a-${i}`, `b-${i}`));
    const page2Pairs = Array.from({ length: 23 }, (_, i) =>
      pair(`p-${50 + i}`, `a-${50 + i}`, `b-${50 + i}`),
    );
    const fetchPage = vi.fn().mockResolvedValueOnce({
      pairs: page2Pairs.map((p) => ({
        id: p.id,
        confidence: 85,
        reasonKey: "name",
        contacts: p.contacts,
      })),
      total: 73,
      page: 2,
      limit: 50,
      hasMore: false,
    });

    const result = await fetchDuplicatePairPages({
      startPage: 2,
      maxPages: 10,
      limit: 50,
      seedPairs: page1Pairs,
      initialTotal: 73,
      fetchPage,
      mapPair: (raw) => ({
        id: raw.id,
        confidence: raw.confidence,
        contacts: raw.contacts as [Contact, Contact],
      }),
    });

    expect(fetchPage).toHaveBeenCalledWith(2, 50);
    expect(result.pairs).toHaveLength(73);
    expect(result.total).toBe(73);
    expect(result.hasMore).toBe(false);
  });
});

describe("extractMergeErrorMessage", () => {
  it("surfaces field-level backend validation issues instead of generic Invalid request", () => {
    const err = {
      status: 400,
      body: {
        type: "validation_error",
        message: "Invalid request",
        details: {
          issues: [{ path: "merged.phones.0.number", message: "Invalid phone number for +92" }],
        },
      },
    };
    expect(extractMergeErrorMessage(err)).toBe(
      "merged.phones.0.number: Invalid phone number for +92",
    );
  });
});

describe("runBatchMergeRounds", () => {
  it("keeps reloading and merging until no pairs remain (e.g. 204 pairs over several rounds)", async () => {
    const rounds = [[pair("p1", "a", "b")], [pair("p2", "c", "d"), pair("p3", "x", "y")], []];
    const mergeRound = vi.fn(async (pairs: readonly BatchMergePair[]) => ({
      merged: pairs.length - (pairs.some((p) => p.id === "p3") ? 1 : 0),
      failed: 0,
      skippedAlreadyMerged: 0,
      mergedPairIds: pairs.map((p) => p.id),
      failures: pairs.some((p) => p.id === "p3") ? [{ pairId: "p3", message: "boom" }] : [],
    }));
    let call = 0;
    const reloadPairs = vi.fn(async () => rounds[++call] ?? []);
    const result = await runBatchMergeRounds({ initialPairs: rounds[0], mergeRound, reloadPairs });
    expect(mergeRound).toHaveBeenCalledTimes(2);
    expect(result.merged).toBe(2);
    expect(result.failed).toBe(1);
  });

  it("stops when a round merges nothing so failing pairs do not loop forever", async () => {
    const mergeRound = vi.fn(async () => ({
      merged: 0,
      failed: 1,
      skippedAlreadyMerged: 0,
      mergedPairIds: [],
      failures: [{ pairId: "p1", message: "x" }],
    }));
    const reloadPairs = vi.fn(async () => [pair("p1", "a", "b")]);
    const result = await runBatchMergeRounds({
      initialPairs: [pair("p1", "a", "b")],
      mergeRound,
      reloadPairs,
    });
    expect(mergeRound).toHaveBeenCalledTimes(1);
    expect(reloadPairs).not.toHaveBeenCalled();
    expect(result.failed).toBe(1);
  });

  it("retries a rate-limited (429) pair once after the Retry-After delay before marking it failed", async () => {
    const rateLimitError = Object.assign(new Error("Too many requests"), {
      status: 429,
      retryAfterSeconds: 2,
    });
    const sleep = vi.fn(async () => undefined);
    const onMerge = vi
      .fn()
      .mockRejectedValueOnce(rateLimitError)
      .mockResolvedValueOnce(contact("a", "2026-01-02T00:00:00.000Z"));

    const result = await runBatchMerge([pair("p1", "a", "b")], {}, onMerge, undefined, { sleep });

    expect(sleep).toHaveBeenCalledWith(2000);
    expect(onMerge).toHaveBeenCalledTimes(2);
    expect(result.merged).toBe(1);
    expect(result.failed).toBe(0);
  });

  it("recovers when a pair hits 429 rate-limit and then 409 version conflict by refreshing both keep and other, and fires onPairMerged live", async () => {
    const rateLimitError = Object.assign(new Error("Too many requests"), {
      status: 429,
      retryAfterSeconds: 1,
    });
    const conflictError = {
      status: 409,
      body: {
        type: "conflict",
        message: "This contact was changed by someone else. Reload it and try again.",
      },
    };
    const sleep = vi.fn(async () => undefined);
    const refreshContact = vi.fn(async (id: string) =>
      id === "a"
        ? contact("a", "2026-01-05T00:00:00.000Z")
        : contact("b", "2026-01-04T00:00:00.000Z"),
    );
    const onPairMerged = vi.fn();
    const onMerge = vi
      .fn()
      .mockRejectedValueOnce(rateLimitError)
      .mockRejectedValueOnce(conflictError)
      .mockResolvedValueOnce(contact("a", "2026-01-06T00:00:00.000Z"));

    const result = await runBatchMerge([pair("p1", "a", "b")], {}, onMerge, undefined, {
      sleep,
      refreshContact,
      onPairMerged,
    });

    expect(result.merged).toBe(1);
    expect(result.failed).toBe(0);
    expect(refreshContact).toHaveBeenCalledWith("a");
    expect(refreshContact).toHaveBeenCalledWith("b");
    expect(onMerge.mock.calls[2]?.[0]).toMatchObject({
      id: "a",
      updatedAt: "2026-01-05T00:00:00.000Z",
    });
    expect(onMerge.mock.calls[2]?.[1]).toMatchObject({
      id: "b",
      updatedAt: "2026-01-04T00:00:00.000Z",
    });
    expect(onPairMerged).toHaveBeenCalledTimes(1);
  });

  it("treats a 404 Delete contact not found error as already resolved instead of failing the batch", async () => {
    const notFoundError = {
      status: 404,
      body: { type: "not_found", message: "Delete contact not found" },
    };
    const onMerge = vi.fn().mockRejectedValueOnce(notFoundError);

    const result = await runBatchMerge([pair("p1", "a", "b")], {}, onMerge);

    expect(result.failed).toBe(0);
    expect(result.skippedAlreadyMerged).toBe(1);
    expect(result.mergedPairIds).toEqual(["p1"]);
  });
});
