import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpDomainError } from "@mms/be-core/http/errors";
import {
  resolveTemporaryGrantPatch,
  resolveTemporaryRoleAssignment,
} from "../tenant/lib/temporaryRole.js";

const NOW = new Date("2026-12-10T09:00:00.000Z");

describe("resolveTemporaryRoleAssignment", () => {
  it("returns null for a permanent role", () => {
    expect(resolveTemporaryRoleAssignment({}, NOW)).toBeNull();
    expect(resolveTemporaryRoleAssignment({ temporaryRole: false }, NOW)).toBeNull();
  });

  it("normalizes a calendar expiry to the end of that day", () => {
    expect(
      resolveTemporaryRoleAssignment({ temporaryRole: true, roleExpiry: "2026-12-31" }, NOW),
    ).toEqual({ temporaryRole: true, roleExpiry: "2026-12-31T23:59:59.999Z" });
  });

  it("accepts today's date as a still-valid expiry", () => {
    expect(
      resolveTemporaryRoleAssignment({ temporaryRole: true, roleExpiry: "2026-12-10" }, NOW),
    ).toEqual({ temporaryRole: true, roleExpiry: "2026-12-10T23:59:59.999Z" });
  });

  it("rejects a temporary role without an expiry", () => {
    expect(() => resolveTemporaryRoleAssignment({ temporaryRole: true }, NOW)).toThrow(
      HttpDomainError,
    );
    try {
      resolveTemporaryRoleAssignment({ temporaryRole: true, roleExpiry: "  " }, NOW);
    } catch (error) {
      expect((error as HttpDomainError).type).toBe("role_expiry_required");
    }
  });

  it("rejects an unparseable or past expiry", () => {
    try {
      resolveTemporaryRoleAssignment({ temporaryRole: true, roleExpiry: "soon" }, NOW);
      throw new Error("expected rejection");
    } catch (error) {
      expect((error as HttpDomainError).type).toBe("role_expiry_required");
    }

    try {
      resolveTemporaryRoleAssignment({ temporaryRole: true, roleExpiry: "2026-12-09" }, NOW);
      throw new Error("expected rejection");
    } catch (error) {
      expect((error as HttpDomainError).type).toBe("role_expiry_past");
    }
  });

  it("rejects an expiry sent without the temporary-role flag", () => {
    try {
      resolveTemporaryRoleAssignment({ roleExpiry: "2026-12-31" }, NOW);
      throw new Error("expected rejection");
    } catch (error) {
      expect((error as HttpDomainError).type).toBe("role_expiry_without_temporary_role");
    }
  });
});

describe("resolveTemporaryGrantPatch", () => {
  // The patch reads the real clock; pin it so the fixed expiry dates never go stale.
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("records the current role as the fallback for a temporary grant", () => {
    expect(
      resolveTemporaryGrantPatch({
        temporaryRole: true,
        roleExpiry: "2026-12-31",
        nextRole: "registrar",
        currentRole: "teacher",
        roleLocked: false,
      }),
    ).toEqual({
      temporaryRole: true,
      roleExpiry: "2026-12-31T23:59:59.999Z",
      rolePriorRole: "teacher",
    });
  });

  it("requires a different role for a temporary grant", () => {
    expect(() =>
      resolveTemporaryGrantPatch({
        temporaryRole: true,
        roleExpiry: "2026-12-31",
        nextRole: "teacher",
        currentRole: "teacher",
        roleLocked: false,
      }),
    ).toThrow(HttpDomainError);
    expect(() =>
      resolveTemporaryGrantPatch({
        temporaryRole: true,
        roleExpiry: "2026-12-31",
        nextRole: undefined,
        currentRole: "teacher",
        roleLocked: false,
      }),
    ).toThrow(HttpDomainError);
  });

  it("refuses to time-limit a faculty-managed role", () => {
    try {
      resolveTemporaryGrantPatch({
        temporaryRole: true,
        roleExpiry: "2026-12-31",
        nextRole: "registrar",
        currentRole: "teacher",
        roleLocked: true,
      });
      throw new Error("expected rejection");
    } catch (error) {
      expect((error as HttpDomainError).type).toBe("temporary_role_locked");
    }
  });

  it("clears markers on a permanent role change and leaves them alone otherwise", () => {
    expect(
      resolveTemporaryGrantPatch({
        nextRole: "librarian",
        currentRole: "teacher",
        roleLocked: false,
      }),
    ).toEqual({ temporaryRole: null, roleExpiry: null, rolePriorRole: null });
    expect(
      resolveTemporaryGrantPatch({
        nextRole: "teacher",
        currentRole: "teacher",
        roleLocked: false,
      }),
    ).toEqual({});
  });
});
