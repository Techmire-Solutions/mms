import { beforeEach, describe, expect, it, vi } from "vitest";

type EventListener = (...args: unknown[]) => void;

type FakeSubscriber = {
  status?: string;
  subscribe: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
  off: ReturnType<typeof vi.fn>;
  unsubscribe: ReturnType<typeof vi.fn>;
  emit: (event: string, ...args: unknown[]) => void;
};

const mocks = vi.hoisted(() => ({
  subscriber: null as FakeSubscriber | null,
  redisDel: vi.fn(),
  redisDelPattern: vi.fn(),
}));

// The invalidation subscriber reads the Redis clients from the kernel package;
// mocking the package specifier intercepts the relative import in cacheInvalidation.ts.
vi.mock("../../redis/index.js", () => ({
  getRedisClient: () => null,
  getRedisSubscriberClient: () => mocks.subscriber,
  redisDel: mocks.redisDel,
  redisDelPattern: mocks.redisDelPattern,
}));

function makeSubscriber(options?: {
  status?: string;
  subscribeImpl?: (channel: string, callback?: (err: Error | null) => void) => Promise<void>;
}): FakeSubscriber {
  const listeners = new Map<string, Set<EventListener>>();

  const subscriber: FakeSubscriber = {
    status: options?.status,
    subscribe: vi.fn((channel: string, callback?: (err: Error | null) => void) => {
      if (options?.subscribeImpl) {
        return options.subscribeImpl(channel, callback);
      }
      callback?.(null);
      return Promise.resolve();
    }),
    on: vi.fn((event: string, listener: EventListener) => {
      let set = listeners.get(event);
      if (!set) {
        set = new Set();
        listeners.set(event, set);
      }
      set.add(listener);
    }),
    off: vi.fn((event: string, listener: EventListener) => {
      listeners.get(event)?.delete(listener);
    }),
    unsubscribe: vi.fn().mockResolvedValue(undefined),
    emit: (event: string, ...args: unknown[]) => {
      for (const listener of listeners.get(event) ?? []) {
        listener(...args);
      }
    },
  };

  return subscriber;
}

describe("cache invalidation subscriber startup", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.subscriber = null;
  });

  it("subscribes once from the production bootstrap path", async () => {
    mocks.subscriber = makeSubscriber();
    const { startCacheInvalidationSubscriber, hasCacheInvalidationSubscriber } =
      await import("../cacheInvalidation.js");

    expect(startCacheInvalidationSubscriber()).toBe(true);
    expect(mocks.subscriber.subscribe).toHaveBeenCalledTimes(1);
    expect(mocks.subscriber.subscribe).toHaveBeenCalledWith(
      "mms:cache-invalidation",
      expect.any(Function),
    );
    expect(hasCacheInvalidationSubscriber()).toBe(true);

    // Idempotent: a second boot-time call must not register a duplicate listener.
    expect(startCacheInvalidationSubscriber()).toBe(true);
    expect(mocks.subscriber.subscribe).toHaveBeenCalledTimes(1);
  });

  it("reports an unavailable subscriber instead of pretending invalidation works", async () => {
    const { startCacheInvalidationSubscriber, hasCacheInvalidationSubscriber } =
      await import("../cacheInvalidation.js");

    expect(startCacheInvalidationSubscriber()).toBe(false);
    expect(hasCacheInvalidationSubscriber()).toBe(false);
  });

  it("defers subscribe until ready when subscriber starts connecting and evicts L1 on message", async () => {
    const subscriber = makeSubscriber({ status: "connecting" });
    mocks.subscriber = subscriber;

    const { startCacheInvalidationSubscriber, CACHE_INVALIDATION_CHANNEL } =
      await import("../cacheInvalidation.js");
    const { l1LruCache } = await import("../multiTierCache.js");
    l1LruCache.clear();
    l1LruCache.set("tenant:dq:rbac:matrix", { u1: { role: "admin" } });

    expect(startCacheInvalidationSubscriber()).toBe(true);
    expect(subscriber.subscribe).not.toHaveBeenCalled();

    subscriber.status = "ready";
    subscriber.emit("ready");

    expect(subscriber.subscribe).toHaveBeenCalledTimes(1);
    expect(subscriber.subscribe).toHaveBeenCalledWith(
      CACHE_INVALIDATION_CHANNEL,
      expect.any(Function),
    );

    subscriber.emit(
      "message",
      CACHE_INVALIDATION_CHANNEL,
      JSON.stringify({
        tenantId: "dq",
        domain: "rbac",
        key: "matrix",
        senderNodeId: "other-worker",
        timestamp: Date.now(),
      }),
    );

    expect(l1LruCache.has("tenant:dq:rbac:matrix")).toBe(false);
  });

  it("re-subscribes and clears stale L1 cache on reconnect", async () => {
    const subscriber = makeSubscriber({ status: "ready" });
    mocks.subscriber = subscriber;

    const { startCacheInvalidationSubscriber } = await import("../cacheInvalidation.js");
    const { l1LruCache } = await import("../multiTierCache.js");
    l1LruCache.clear();

    expect(startCacheInvalidationSubscriber()).toBe(true);
    expect(subscriber.subscribe).toHaveBeenCalledTimes(1);

    l1LruCache.set("tenant:dq:rbac:matrix", { u1: { role: "admin" } });

    subscriber.status = "reconnecting";
    subscriber.emit("close");
    subscriber.status = "ready";
    subscriber.emit("ready");

    expect(subscriber.subscribe).toHaveBeenCalledTimes(2);
    expect(l1LruCache.has("tenant:dq:rbac:matrix")).toBe(false);
  });

  it("retries subscription on next ready after a transient subscribe error", async () => {
    let attempts = 0;
    const subscriber = makeSubscriber({
      status: "connecting",
      subscribeImpl: (_channel, callback) => {
        attempts += 1;
        if (attempts === 1) {
          const err = new Error("Stream isn't writeable");
          callback?.(err);
          return Promise.reject(err);
        }
        callback?.(null);
        return Promise.resolve();
      },
    });
    mocks.subscriber = subscriber;

    const { startCacheInvalidationSubscriber } = await import("../cacheInvalidation.js");
    expect(startCacheInvalidationSubscriber()).toBe(true);

    subscriber.status = "ready";
    subscriber.emit("ready");
    await Promise.resolve();

    expect(subscriber.subscribe).toHaveBeenCalledTimes(1);

    subscriber.emit("ready");
    await Promise.resolve();

    expect(subscriber.subscribe).toHaveBeenCalledTimes(2);
  });
});
