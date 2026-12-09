import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { registerServiceWorkerDeferred } from "./registerServiceWorkerDeferred";

vi.mock("./runAfterFirstPaint", () => ({
  runAfterFirstPaint: (cb: () => void) => {
    cb();
    return () => {};
  },
}));

describe("registerServiceWorkerDeferred", () => {
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, "navigator", {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
  });

  it("registers service worker after first paint with updateViaCache: none and checks for updates", async () => {
    const updateMock = vi.fn().mockResolvedValue(undefined);
    const registerMock = vi.fn().mockResolvedValue({ update: updateMock });
    Object.defineProperty(globalThis, "navigator", {
      value: {
        ...originalNavigator,
        serviceWorker: {
          register: registerMock,
        },
      },
      configurable: true,
      writable: true,
    });

    registerServiceWorkerDeferred();

    // Allow promise microtasks to resolve
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(registerMock).toHaveBeenCalledWith("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    expect(updateMock).toHaveBeenCalledTimes(1);
  });

  it("safely no-ops when serviceWorker is not supported", () => {
    Object.defineProperty(globalThis, "navigator", {
      value: {},
      configurable: true,
      writable: true,
    });

    expect(() => registerServiceWorkerDeferred()).not.toThrow();
  });
});
