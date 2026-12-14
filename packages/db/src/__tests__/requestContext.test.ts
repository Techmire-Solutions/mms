import { describe, expect, it } from "vitest";
import { beginRequestUserScope, bindRequestUserId, getRequestUserId } from "../request-context.js";

describe("request user context", () => {
  it("delivers a user bound after async work starts to that work", async () => {
    // Arrange: some auth hook enters a scope before verification, then starts a handler
    // whose async context is already created.
    beginRequestUserScope();
    let observed: string | null = null;
    const pending = new Promise<void>((resolve) => {
      setTimeout(() => {
        observed = getRequestUserId();
        resolve();
      }, 0);
    });

    // Act: the async verification finishes and binds the verified user.
    bindRequestUserId("u-verified");
    await pending;

    // Assert
    expect(observed).toBe("u-verified");
  });

  it("keeps direct bind/get behavior outside a pre-started scope", () => {
    bindRequestUserId("u-direct");
    expect(getRequestUserId()).toBe("u-direct");
    bindRequestUserId(null);
    expect(getRequestUserId()).toBeNull();
  });
});
