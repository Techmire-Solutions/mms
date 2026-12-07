import { describe, expect, it, vi } from "vitest";
import {
  mergeLanguagePack,
  registerLanguagePack,
  subscribeLanguagePack,
} from "./appTranslations.js";

describe("language pack subscriptions", () => {
  it("notifies listeners when a pack is registered or merged", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLanguagePack(listener);

    registerLanguagePack("ar", { "common.loading": "…" });
    mergeLanguagePack("en", { "common.loading": "Loading…" });

    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    mergeLanguagePack("en", { "common.loading": "Loading…" });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
