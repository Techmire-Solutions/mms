import { afterEach, describe, expect, it, vi } from "vitest";
import { getQueuePrefix, MMS_QUEUE_NAMESPACE } from "../bullmq.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getQueuePrefix", () => {
  it("given no QUEUE_PREFIX, should never use the bare BullMQ default that other processes share", () => {
    vi.stubEnv("QUEUE_PREFIX", "");
    expect(getQueuePrefix()).toBe(`bull:${MMS_QUEUE_NAMESPACE}`);
    expect(getQueuePrefix()).not.toBe("bull");
  });

  it("given QUEUE_PREFIX, should keep the MMS namespace under it", () => {
    vi.stubEnv("QUEUE_PREFIX", " staging ");
    expect(getQueuePrefix()).toBe("staging:mmsv2");
  });
});
