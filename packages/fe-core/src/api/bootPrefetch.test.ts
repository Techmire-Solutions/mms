import { afterEach, describe, expect, it, vi } from "vitest";
import {
  bootPrefetchPaths,
  resetBootPrefetch,
  startBootPrefetch,
  takeBootPrefetchedResponse,
} from "./bootPrefetch.js";

afterEach(() => {
  resetBootPrefetch();
});

describe("bootPrefetchPaths", () => {
  it("starts the tenant-independent boot requests and the workspace lookup", () => {
    expect(bootPrefetchPaths("dq")).toEqual([
      "/api/auth/session",
      "/api/db/objects/global_settings",
      "/api/db/objects/branding",
      "/api/workspace/by-subdomain/dq",
    ]);
  });

  it("omits the workspace lookup when the host carries no subdomain", () => {
    expect(bootPrefetchPaths(null)).not.toContain("/api/workspace/by-subdomain/null");
  });
});

describe("startBootPrefetch", () => {
  it("issues every path in parallel with credentials", () => {
    const fetchImpl = vi.fn(() => Promise.resolve(new Response("{}")));
    startBootPrefetch(["/api/auth/session", "/api/db/objects/branding"], fetchImpl as never);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl).toHaveBeenCalledWith("/api/auth/session", {
      credentials: "include",
      headers: { accept: "application/json" },
    });
  });

  it("does not start the same path twice", () => {
    const fetchImpl = vi.fn(() => Promise.resolve(new Response("{}")));
    startBootPrefetch(["/api/auth/session"], fetchImpl as never);
    startBootPrefetch(["/api/auth/session"], fetchImpl as never);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("survives a synchronous fetch throw", () => {
    const fetchImpl = vi.fn(() => {
      throw new Error("offline");
    });
    expect(() => startBootPrefetch(["/api/auth/session"], fetchImpl as never)).not.toThrow();
    expect(takeBootPrefetchedResponse("/api/auth/session")).toBeUndefined();
  });
});

describe("takeBootPrefetchedResponse", () => {
  it("hands the response over once, then falls back to a normal request", async () => {
    startBootPrefetch(["/api/auth/session"], (() =>
      Promise.resolve(new Response("prefetched"))) as never);

    const taken = takeBootPrefetchedResponse("/api/auth/session");
    expect(taken).toBeDefined();
    await expect((await taken)!.text()).resolves.toBe("prefetched");
    // Second caller must get nothing: a Response body is single-read.
    expect(takeBootPrefetchedResponse("/api/auth/session")).toBeUndefined();
  });

  it("drops a failed prefetch so the real caller still requests and can handle the error", async () => {
    let reject: (error: unknown) => void = () => undefined;
    const failing = new Promise<Response>((_resolve, rej) => {
      reject = rej;
    });
    const fetchImpl = vi.fn(() => failing);
    startBootPrefetch(["/api/auth/session"], fetchImpl as never);

    const taken = takeBootPrefetchedResponse("/api/auth/session");
    expect(taken).toBeDefined();
    reject(new Error("boom"));
    await expect(taken).rejects.toThrow("boom");

    // The entry is gone, so a later real boot does its own fetch and handles it.
    expect(takeBootPrefetchedResponse("/api/auth/session")).toBeUndefined();
    startBootPrefetch(["/api/auth/session"], (() => Promise.resolve(new Response("{}"))) as never);
    expect(takeBootPrefetchedResponse("/api/auth/session")).toBeDefined();
  });

  it("returns undefined when no prefetch ran", () => {
    expect(takeBootPrefetchedResponse("/api/module-access")).toBeUndefined();
  });
});
