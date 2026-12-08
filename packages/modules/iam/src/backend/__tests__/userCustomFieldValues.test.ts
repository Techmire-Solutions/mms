import { describe, expect, it, vi } from "vitest";
import { HttpDomainError } from "@mms/be-core/http/errors";
import {
  RESERVED_USER_INPUT_KEYS,
  resolveUserCustomFieldValues,
} from "../tenant/lib/userCustomFieldValues.js";

const registry = () =>
  ({
    customFields: [
      { id: "department" },
      { id: "hafizStatus" },
      { id: "score" },
      { id: "note" },
      { id: "disabledField" },
    ],
  }) as never;

function expectHttpError(
  promise: Promise<unknown>,
  statusCode: number,
  type: string,
): Promise<void> {
  return promise.then(
    () => {
      throw new Error(`Expected a ${statusCode} ${type} rejection`);
    },
    (error: unknown) => {
      expect(error).toBeInstanceOf(HttpDomainError);
      expect((error as HttpDomainError).statusCode).toBe(statusCode);
      expect((error as HttpDomainError).type).toBe(type);
    },
  );
}

describe("resolveUserCustomFieldValues", () => {
  it("returns an empty map without loading the registry when no values were sent", async () => {
    const loadConfig = vi.fn(registry);
    await expect(resolveUserCustomFieldValues(undefined, loadConfig)).resolves.toEqual({});
    await expect(resolveUserCustomFieldValues(null, loadConfig)).resolves.toEqual({});
    await expect(resolveUserCustomFieldValues({}, loadConfig)).resolves.toEqual({});
    expect(loadConfig).not.toHaveBeenCalled();
  });

  it("keeps scalar values defined in the tenant field registry", async () => {
    await expect(
      resolveUserCustomFieldValues(
        { department: "Sciences", hafizStatus: true, score: 12.5, note: null },
        registry,
      ),
    ).resolves.toEqual({
      department: "Sciences",
      hafizStatus: true,
      score: 12.5,
      note: null,
    });
  });

  it("accepts a defined-but-disabled field so editing a record cannot 400", async () => {
    await expect(
      resolveUserCustomFieldValues({ disabledField: "kept" }, registry),
    ).resolves.toEqual({ disabledField: "kept" });
  });

  it("rejects unknown custom-field ids instead of silently dropping them", async () => {
    await expectHttpError(
      resolveUserCustomFieldValues({ notConfigured: "x" }, registry),
      400,
      "unknown_custom_field",
    );
  });

  it("rejects server-managed fields smuggled through the custom-field map", async () => {
    for (const reserved of ["role", "passwordHash", "workspaceSubdomain", "status", "deletedAt"]) {
      await expectHttpError(
        resolveUserCustomFieldValues({ [reserved]: "super_admin" }, registry),
        400,
        "reserved_user_field",
      );
    }
    expect(RESERVED_USER_INPUT_KEYS.has("role")).toBe(true);
  });

  it("rejects non-scalar and oversized values", async () => {
    await expect(
      resolveUserCustomFieldValues({ department: { nested: true } }, registry),
    ).rejects.toBeInstanceOf(HttpDomainError);
    await expect(
      resolveUserCustomFieldValues({ department: ["a"] }, registry),
    ).rejects.toBeInstanceOf(HttpDomainError);
    await expect(
      resolveUserCustomFieldValues({ department: "x".repeat(2001) }, registry),
    ).rejects.toBeInstanceOf(HttpDomainError);
  });

  it("rejects a non-object payload", async () => {
    await expect(resolveUserCustomFieldValues("not-a-map", registry)).rejects.toBeInstanceOf(
      HttpDomainError,
    );
    await expect(
      resolveUserCustomFieldValues([{ department: "x" }], registry),
    ).rejects.toBeInstanceOf(HttpDomainError);
  });

  it("skips undefined entries so a partial patch cannot clear other fields", async () => {
    await expect(
      resolveUserCustomFieldValues({ department: undefined, hafizStatus: "done" }, registry),
    ).resolves.toEqual({ hafizStatus: "done" });
  });
});
