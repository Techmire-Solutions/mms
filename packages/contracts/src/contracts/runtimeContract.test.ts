/**
 * @file runtimeContract.test.ts
 * @description Drift guard: the generated runtime route table must describe
 * exactly the routes `rootContract` declares — same nesting, same method, path,
 * response statuses, and content type. A contract change without regeneration
 * fails here instead of at runtime in the browser client.
 */
import { describe, expect, it } from "vitest";
import { rootContract } from "./index.js";
import { runtimeContractRoutes } from "./runtimeContract.generated.js";

type RouteSpec = {
  method?: string;
  path?: string;
  responses?: Record<string, unknown>;
  contentType?: string;
};

function isRoute(value: unknown): value is RouteSpec {
  return value !== null && typeof value === "object" && "method" in value && "path" in value;
}

/** Same flattening rule as the generator: nested routers join with dots. */
function walk(node: unknown, prefix: string, out: Record<string, string>): Record<string, string> {
  if (node === null || typeof node !== "object") return out;
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isRoute(value)) {
      out[path] = [
        value.method,
        value.path,
        Object.keys(value.responses ?? {}).join(","),
        ...(typeof value.contentType === "string" ? [value.contentType] : []),
      ].join(" ");
    } else {
      walk(value, path, out);
    }
  }
  return out;
}

describe("runtimeContractRoutes", () => {
  const expected = walk(rootContract, "", {});

  it("covers every rootContract route and nothing else", () => {
    expect(Object.keys(runtimeContractRoutes).sort()).toEqual(Object.keys(expected).sort());
  });

  it("agrees on method, path, statuses, and content type for every route", () => {
    const mismatches = Object.entries(expected)
      .filter(([key, spec]) => runtimeContractRoutes[key] !== spec)
      .map(([key, spec]) => ({ key, expected: spec, actual: runtimeContractRoutes[key] }));
    expect(mismatches).toEqual([]);
  });

  it("encodes at least one nested router group", () => {
    // Proves the dot-joined nesting rule is exercised, not just top-level routes.
    expect(Object.keys(expected).some((key) => key.includes("."))).toBe(true);
  });
});
