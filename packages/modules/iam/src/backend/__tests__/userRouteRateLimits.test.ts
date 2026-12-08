import Fastify, { type FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { userContractRouter } from "../tenant/routes/userContractRouter.js";

interface CollectedRoute {
  method: string;
  url: string;
  hasRateLimitHook: boolean;
}

const openApps: FastifyInstance[] = [];

async function collectRoutes(): Promise<CollectedRoute[]> {
  const collected: CollectedRoute[] = [];
  const app = Fastify();
  app.addHook("onRequest", async (request) => {
    (request as unknown as { user?: unknown }).user = {
      id: "u-admin",
      role: "admin",
      name: "Admin",
      email: "admin@demo.local",
    };
  });
  app.addHook("onRoute", (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    for (const method of methods) {
      if (method === "HEAD") continue;
      collected.push({
        method,
        url: route.url,
        hasRateLimitHook: Boolean(route.preHandler),
      });
    }
  });
  await app.register(userContractRouter);
  await app.ready();
  openApps.push(app);
  return collected;
}

afterEach(async () => {
  await Promise.all(openApps.splice(0).map((app) => app.close()));
});

describe("users route rate limiting", () => {
  it("throttles every destructive and write route, and leaves reads unthrottled", async () => {
    const routes = await collectRoutes();
    const find = (method: string, url: string) =>
      routes.find((route) => route.method === method && route.url === url);

    // Guard against a silent rename: every expected route must exist.
    expect(routes.map((route) => `${route.method} ${route.url}`)).toEqual(
      expect.arrayContaining([
        "GET /api/users",
        "POST /api/users",
        "POST /api/users/invite",
        "PATCH /api/users/:id",
        "DELETE /api/users/:id",
        "POST /api/users/:id/restore",
        "POST /api/users/:id/verify-email",
        "POST /api/users/:id/reset-password",
        "POST /api/users/bulk-delete",
        "POST /api/users/bulk-restore",
        "PUT /api/users/bulk",
      ]),
    );

    for (const [method, url] of [
      ["DELETE", "/api/users/:id"],
      ["POST", "/api/users/:id/restore"],
      ["POST", "/api/users/:id/verify-email"],
      ["POST", "/api/users/bulk-delete"],
      ["POST", "/api/users/bulk-restore"],
      ["POST", "/api/users"],
      ["POST", "/api/users/invite"],
      ["PATCH", "/api/users/:id"],
      ["PUT", "/api/users/bulk"],
      ["POST", "/api/users/:id/reset-password"],
    ] as const) {
      expect(find(method, url), `${method} ${url} must be rate limited`).toMatchObject({
        hasRateLimitHook: true,
      });
    }

    // Reads are covered by the global limiter only.
    expect(find("GET", "/api/users")?.hasRateLimitHook).toBe(false);
  });
});
