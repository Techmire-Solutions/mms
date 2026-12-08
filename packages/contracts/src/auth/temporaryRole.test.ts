import { describe, expect, it } from "vitest";
import { isTemporaryRoleExpired, normalizeRoleExpiry } from "./temporaryRole.js";

describe("temporary role expiry", () => {
  it("normalizes a calendar date to the end of that day", () => {
    expect(normalizeRoleExpiry("2026-12-10")).toBe("2026-12-10T23:59:59.999Z");
    expect(normalizeRoleExpiry(" 2026-12-10 ")).toBe("2026-12-10T23:59:59.999Z");
  });

  it("keeps an explicit instant and rejects junk", () => {
    expect(normalizeRoleExpiry("2026-12-10T09:30:00.000Z")).toBe("2026-12-10T09:30:00.000Z");
    expect(normalizeRoleExpiry("")).toBeNull();
    expect(normalizeRoleExpiry(undefined)).toBeNull();
    expect(normalizeRoleExpiry("not-a-date")).toBeNull();
  });

  it("treats only a passed instant as expired", () => {
    const now = new Date("2026-12-10T12:00:00.000Z");
    expect(isTemporaryRoleExpired("2026-12-10", now)).toBe(false);
    expect(isTemporaryRoleExpired("2026-12-09", now)).toBe(true);
    expect(isTemporaryRoleExpired("2026-12-10T11:59:00.000Z", now)).toBe(true);
    expect(isTemporaryRoleExpired(undefined, now)).toBe(false);
    expect(isTemporaryRoleExpired("garbage", now)).toBe(false);
  });
});
