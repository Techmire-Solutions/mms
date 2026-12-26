import { beforeEach, describe, expect, it, vi } from "vitest";

const mockSaveContactPreferences = vi.fn();
const mockInvalidateDuplicateScanCache = vi.fn();

vi.mock("../use-cases/contactPreferencesService.js", () => ({
  loadContactPreferences: vi.fn(),
  saveContactPreferences: (...args: unknown[]) => mockSaveContactPreferences(...args),
}));

vi.mock("../use-cases/contactDuplicateScanUseCases.js", () => ({
  invalidateDuplicateScanCache: (...args: unknown[]) => mockInvalidateDuplicateScanCache(...args),
}));

const mockLoadContactFieldConfig = vi.fn();
const mockSaveContactFieldConfig = vi.fn();
vi.mock("../use-cases/contactConfigService.js", () => ({
  loadContactFieldConfig: (...args: unknown[]) => mockLoadContactFieldConfig(...args),
  saveContactFieldConfig: (...args: unknown[]) => mockSaveContactFieldConfig(...args),
}));

vi.mock("../routes/tenant/contactRouteHelpers.js", () => ({
  auditContact: vi.fn(),
}));

import {
  saveContactFieldConfigPatch,
  saveContactPreferencesAndInvalidateDuplicates,
} from "../routes/index.js";

describe("contact field-config save", () => {
  it("keeps stored keys the request does not mention", async () => {
    const pageTabs = [{ key: "work", label: "Work" }];
    mockLoadContactFieldConfig.mockResolvedValue({ version: 2, requiredTabs: [], pageTabs });
    mockSaveContactFieldConfig.mockImplementation(async (config: unknown) => config);

    await saveContactFieldConfigPatch({ version: 2, requiredTabs: ["phones"] });

    expect(mockSaveContactFieldConfig).toHaveBeenCalledWith({
      version: 2,
      requiredTabs: ["phones"],
      pageTabs,
    });
  });

  it("saves the request as is when nothing was stored yet", async () => {
    mockLoadContactFieldConfig.mockResolvedValue(null);
    mockSaveContactFieldConfig.mockImplementation(async (config: unknown) => config);
    await expect(saveContactFieldConfigPatch({ version: 1 })).resolves.toEqual({ version: 1 });
  });
});

describe("contact preferences cache invalidation (C-01)", () => {
  beforeEach(() => {
    mockSaveContactPreferences.mockReset();
    mockInvalidateDuplicateScanCache.mockReset().mockResolvedValue(undefined);
  });

  it("invalidates the duplicate scan cache after a successful preferences save", async () => {
    const saved = { defaultCountry: "PK" };
    mockSaveContactPreferences.mockResolvedValue(saved);

    const result = await saveContactPreferencesAndInvalidateDuplicates({
      defaultCountry: "PK",
    } as never);

    expect(mockSaveContactPreferences).toHaveBeenCalledWith({ defaultCountry: "PK" });
    expect(mockInvalidateDuplicateScanCache).toHaveBeenCalledTimes(1);
    expect(result).toBe(saved);
  });

  it("keeps the save successful when cache invalidation fails", async () => {
    const saved = { defaultCountry: "PK" };
    const onInvalidateError = vi.fn();
    mockSaveContactPreferences.mockResolvedValue(saved);
    mockInvalidateDuplicateScanCache.mockRejectedValue(new Error("redis down"));

    await expect(
      saveContactPreferencesAndInvalidateDuplicates(
        { defaultCountry: "PK" } as never,
        onInvalidateError,
      ),
    ).resolves.toBe(saved);
    expect(onInvalidateError).toHaveBeenCalledWith(expect.any(Error));
  });
});
