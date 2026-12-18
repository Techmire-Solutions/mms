import { describe, expect, it, vi } from "vitest";

const { events, mockRedisDel, mockRedisDelPattern } = vi.hoisted(() => ({
  events: [] as string[],
  mockRedisDel: vi.fn(async (_key?: unknown) => {
    await new Promise((resolve) => setTimeout(resolve, 15));
    events.push("redisDel");
  }),
  mockRedisDelPattern: vi.fn(async (_pattern?: unknown) => {
    await new Promise((resolve) => setTimeout(resolve, 15));
    events.push("redisDelPattern");
  }),
}));

vi.mock("@mms/db/request-context", () => ({
  getRequestTenant: () => "demo",
}));

vi.mock("../logger/index.js", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("../redis/cacheOperations.js", () => ({
  redisDel: (key: unknown) => mockRedisDel(key),
  redisDelPattern: (pattern: unknown) => mockRedisDelPattern(pattern),
}));

vi.mock("./connections.js", async (importOriginal) => ({
  ...((await importOriginal()) as Record<string, unknown>),
  getTenantConnections: () =>
    new Set([
      {
        userId: "u-1",
        socket: {
          bufferedAmount: 0,
          send: () => {
            events.push("wsSend");
          },
          terminate: vi.fn(),
        },
      },
    ]),
  getTenantSseConnections: () => new Set(),
}));

import { broadcastCollection, broadcastTenantCollection } from "./emitters.js";

describe("broadcastCollection", () => {
  it("awaits Redis metrics cache deletion before pushing WebSocket invalidations or resolving", async () => {
    events.length = 0;

    await broadcastCollection("contacts");

    const firstWsIndex = events.indexOf("wsSend");
    const lastRedisIndex = Math.max(
      events.lastIndexOf("redisDel"),
      events.lastIndexOf("redisDelPattern"),
    );

    expect(lastRedisIndex).toBeGreaterThanOrEqual(0);
    expect(firstWsIndex).toBeGreaterThan(lastRedisIndex);
  });
});

describe("broadcastTenantCollection", () => {
  it("given an explicit worker tenant, clears the metrics cache before pushing the update", async () => {
    events.length = 0;
    mockRedisDel.mockClear();

    await broadcastTenantCollection(" Demo ", "contacts");

    const firstWsIndex = events.indexOf("wsSend");
    const lastRedisIndex = Math.max(
      events.lastIndexOf("redisDel"),
      events.lastIndexOf("redisDelPattern"),
    );
    expect(mockRedisDel).toHaveBeenCalledWith("mms:demo:contacts:metrics");
    expect(lastRedisIndex).toBeGreaterThanOrEqual(0);
    expect(firstWsIndex).toBeGreaterThan(lastRedisIndex);
  });

  it("still pushes the update when the cache clear fails", async () => {
    events.length = 0;
    mockRedisDelPattern.mockRejectedValueOnce(new Error("redis down"));

    await expect(broadcastTenantCollection("demo", "contacts")).resolves.toBeUndefined();

    expect(events).toContain("wsSend");
  });
});
