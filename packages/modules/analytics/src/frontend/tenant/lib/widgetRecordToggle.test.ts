import { beforeEach, describe, expect, it, vi } from "vitest";

const apiJson = vi.hoisted(() => vi.fn());
const findCachedCollectionRecord = vi.hoisted(() => vi.fn());
const invalidateQueries = vi.hoisted(() => vi.fn());

vi.mock("@mms/fe-core/api/client", () => ({ apiJson }));
vi.mock("../host/reportLibs", () => ({ findCachedCollectionRecord }));
vi.mock("@mms/fe-core/query/queryClient", () => ({
  queryClientInstance: { invalidateQueries },
}));

import {
  isRestWidgetCollection,
  persistWidgetRecordToggle,
  persistWidgetHasanatDistributionDelete,
} from "./widgetRecordToggle";

describe("widgetRecordToggle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiJson.mockResolvedValue({ ok: true });
    vi.spyOn(window, "dispatchEvent");
  });

  it("rejects a non-REST collection instead of mutating it via the legacy store", async () => {
    await expect(
      persistWidgetRecordToggle({ collectionName: "legacy_thing", recordId: "x" }),
    ).rejects.toThrow("not REST-toggleable");
    expect(apiJson).not.toHaveBeenCalled();
  });

  it("throws when the record is missing from the cache", async () => {
    findCachedCollectionRecord.mockReturnValue(undefined);
    await expect(
      persistWidgetRecordToggle({ collectionName: "finance_invoices", recordId: "inv-1" }),
    ).rejects.toThrow("not found");
  });

  it("couples finance status to paidAmt on the PUT payload", async () => {
    findCachedCollectionRecord.mockReturnValue({ status: "unpaid", finalAmt: 500 });

    await persistWidgetRecordToggle({ collectionName: "finance_invoices", recordId: "inv-1" });

    expect(apiJson).toHaveBeenCalledTimes(1);
    const [url, init] = apiJson.mock.calls[0] as [string, { body: string }];
    expect(url).toContain("/invoices/inv-1");
    expect(JSON.parse(init.body)).toEqual({ status: "paid", paidAmt: 500, finalAmt: 500 });
    expect(invalidateQueries).toHaveBeenCalled();
  });

  it("deletes a hasanat distribution and invalidates metrics + aggregates", async () => {
    await persistWidgetHasanatDistributionDelete("dist-1");

    expect(apiJson).toHaveBeenCalledWith(expect.stringContaining("/distributions/dist-1"), {
      method: "DELETE",
    });
    expect(invalidateQueries).toHaveBeenCalledTimes(3);
  });

  it("knows the REST-authoritative collections", () => {
    expect(isRestWidgetCollection("finance_invoices")).toBe(true);
    expect(isRestWidgetCollection("hasanat_distributions")).toBe(true);
    expect(isRestWidgetCollection("legacy_thing")).toBe(false);
  });
});
