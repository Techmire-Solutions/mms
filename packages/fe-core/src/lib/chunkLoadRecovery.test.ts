import { describe, expect, it, vi } from "vitest";
import {
  CHUNK_LOAD_ERROR_EVENT,
  CHUNK_RELOAD_STORAGE_KEY,
  CHUNK_RELOAD_THROTTLE_MS,
  cleanupLegacyServiceWorkers,
  installChunkLoadRecovery,
  isStaleChunkLoadError,
  type ChunkLoadRecoveryDeps,
} from "./chunkLoadRecovery";

function createStorage(initial?: Record<string, string>): Pick<Storage, "getItem" | "setItem"> {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe("chunkLoadRecovery (fe-core)", () => {
  it("purges stale static asset cache and updates SW registrations before reloading on preloadError", async () => {
    const target = new EventTarget();
    const reload = vi.fn();
    const unregister = vi.fn().mockResolvedValue(true);
    const deleteCache = vi.fn().mockResolvedValue(true);
    const storage = createStorage();

    const deps: ChunkLoadRecoveryDeps = {
      target,
      reload,
      now: () => 50_000,
      storage,
      serviceWorker: {
        getRegistrations: vi.fn().mockResolvedValue([{ unregister }]),
      },
      caches: {
        keys: vi
          .fn()
          .mockResolvedValue([
            "workbox-precache-v2-https://dq.mmsv2.aabtaab.com/",
            "mms-static-assets",
            "mms-html-manifest",
            "unrelated",
          ]),
        delete: deleteCache,
      },
    };

    installChunkLoadRecovery(deps);
    const event = new Event(CHUNK_LOAD_ERROR_EVENT, { cancelable: true });
    target.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(storage.getItem(CHUNK_RELOAD_STORAGE_KEY)).toBe("50000");

    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1);
    });
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(deleteCache).toHaveBeenCalledWith("workbox-precache-v2-https://dq.mmsv2.aabtaab.com/");
    expect(deleteCache).toHaveBeenCalledWith("mms-static-assets");
    expect(deleteCache).toHaveBeenCalledWith("mms-html-manifest");
    expect(deleteCache).not.toHaveBeenCalledWith("unrelated");
  });

  it("recovers automatically on dynamic import unhandledrejection (when modulePreload is false)", async () => {
    const target = new EventTarget();
    const reload = vi.fn();
    const unregister = vi.fn().mockResolvedValue(true);
    const deleteCache = vi.fn().mockResolvedValue(true);
    const storage = createStorage();

    installChunkLoadRecovery({
      target,
      reload,
      now: () => 75_000,
      storage,
      serviceWorker: {
        getRegistrations: vi.fn().mockResolvedValue([{ unregister }]),
      },
      caches: {
        keys: vi.fn().mockResolvedValue(["workbox-precache-v2-origin"]),
        delete: deleteCache,
      },
    });

    const rejectionEvent = Object.assign(new Event("unhandledrejection", { cancelable: true }), {
      reason: new TypeError(
        "Failed to fetch dynamically imported module: https://dq.mmsv2.aabtaab.com/assets/ContactsPage-abc123.js",
      ),
    });
    target.dispatchEvent(rejectionEvent);

    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1);
    });
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(deleteCache).toHaveBeenCalledWith("workbox-precache-v2-origin");
  });

  it("identifies browser-specific dynamic import chunk errors without matching unrelated runtime errors", () => {
    expect(
      isStaleChunkLoadError(
        new TypeError("Failed to fetch dynamically imported module: /assets/Foo-123.js"),
      ),
    ).toBe(true);
    expect(isStaleChunkLoadError(new TypeError("error loading dynamically imported module"))).toBe(
      true,
    );
    expect(isStaleChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isStaleChunkLoadError(new Error("Cannot read properties of undefined"))).toBe(false);
  });

  it("throttles repeated preloadError reloads within CHUNK_RELOAD_THROTTLE_MS", async () => {
    const target = new EventTarget();
    const reload = vi.fn();
    let clock = 100_000;
    const storage = createStorage();

    installChunkLoadRecovery({
      target,
      reload,
      now: () => clock,
      storage,
      serviceWorker: null,
      caches: null,
    });

    const first = new Event(CHUNK_LOAD_ERROR_EVENT, { cancelable: true });
    target.dispatchEvent(first);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));

    clock += CHUNK_RELOAD_THROTTLE_MS - 1;
    const second = new Event(CHUNK_LOAD_ERROR_EVENT, { cancelable: true });
    target.dispatchEvent(second);

    expect(second.defaultPrevented).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("cleanupLegacyServiceWorkers unregisters all active registrations and wipes workbox/mms caches", async () => {
    const unregisterA = vi.fn().mockResolvedValue(true);
    const unregisterB = vi.fn().mockResolvedValue(true);
    const deleteCache = vi.fn().mockResolvedValue(true);

    await cleanupLegacyServiceWorkers({
      serviceWorker: {
        getRegistrations: vi
          .fn()
          .mockResolvedValue([{ unregister: unregisterA }, { unregister: unregisterB }]),
      },
      caches: {
        keys: vi
          .fn()
          .mockResolvedValue([
            "workbox-precache-v2-https://mmsv2.aabtaab.com/",
            "mms-static-assets",
            "mms-html-manifest",
            "keep-custom-cache",
          ]),
        delete: deleteCache,
      },
    });

    expect(unregisterA).toHaveBeenCalledTimes(1);
    expect(unregisterB).toHaveBeenCalledTimes(1);
    expect(deleteCache).toHaveBeenCalledWith("workbox-precache-v2-https://mmsv2.aabtaab.com/");
    expect(deleteCache).toHaveBeenCalledWith("mms-static-assets");
    expect(deleteCache).toHaveBeenCalledWith("mms-html-manifest");
    expect(deleteCache).not.toHaveBeenCalledWith("keep-custom-cache");
  });
});
