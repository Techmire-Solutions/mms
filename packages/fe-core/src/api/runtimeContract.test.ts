/**
 * @file runtimeContract.test.ts
 * @description The runtime router must reproduce ts-rest's nested router shape
 * exactly: one route node per table entry, nested groups re-created, response
 * status keys preserved (the client reads them), and content types carried over.
 */
import { describe, expect, it } from "vitest";
import { buildRuntimeRouter } from "./runtimeContract";

describe("buildRuntimeRouter", () => {
  it("expands flat dotted keys back into nested groups", () => {
    const router = buildRuntimeRouter({
      "contacts.picker.search": "GET /contacts/picker/search 200,400",
      "contacts.list": "GET /contacts 200",
    });

    const contacts = router.contacts as Record<string, unknown>;
    expect(Object.keys(router)).toEqual(["contacts"]);
    expect(contacts.list).toEqual({
      method: "GET",
      path: "/contacts",
      responses: { "200": { status: 200 } },
    });
    expect((contacts.picker as Record<string, unknown>).search).toMatchObject({
      method: "GET",
      path: "/contacts/picker/search",
    });
  });

  it("preserves response status keys and optional content type", () => {
    const router = buildRuntimeRouter({
      upload: "POST /files 200,400,401 multipart/form-data",
    });

    const route = router.upload as { responses: object; contentType?: string };
    expect(Object.keys(route.responses)).toEqual(["200", "400", "401"]);
    expect(route.contentType).toBe("multipart/form-data");
  });

  it("leaves contentType absent for JSON routes", () => {
    const route = buildRuntimeRouter({ list: "GET /x 200" }).list as Record<string, unknown>;
    expect("contentType" in route).toBe(false);
  });

  it("shares one frozen response map per status signature", () => {
    const router = buildRuntimeRouter({ a: "GET /a 200", b: "GET /b 200" });
    const a = router.a as { responses: object };
    const b = router.b as { responses: object };
    expect(a.responses).toBe(b.responses);
    expect(Object.isFrozen(a.responses)).toBe(true);
  });

  it("serves a route node for every generated table entry", async () => {
    const { runtimeContractRoutes } = await import("@mms/contracts/runtime-contract");
    const router = buildRuntimeRouter(runtimeContractRoutes);
    const keys = new Set(Object.keys(runtimeContractRoutes));
    let seen = 0;
    const walk = (node: Record<string, unknown>): void => {
      for (const value of Object.values(node)) {
        if (value && typeof value === "object" && "method" in value) seen++;
        else if (value && typeof value === "object") walk(value as Record<string, unknown>);
      }
    };
    walk(router);
    expect(seen).toBe(keys.size);
    expect(keys.size).toBeGreaterThan(500);
  });
});
