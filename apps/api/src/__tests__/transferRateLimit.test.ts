import { describe, expect, it, vi, afterEach } from "vitest";
import Fastify from "fastify";
import rateLimit from "@fastify/rate-limit";
import { z } from "zod";
import { bindRequestTenant } from "@mms/be-core/http";
import { configureJobEnqueuer } from "@mms/be-core/jobs";
import { ARTIFACT_RATE_LIMIT } from "@mms/be-core/http/rate-limit";
import type { BackgroundJobRecord } from "@mms/contracts";

vi.mock("@mms/be-core/audit", () => ({
  recordModernAuditEvent: vi.fn().mockResolvedValue(undefined),
  mapActionStringToAuditType: vi.fn(() => "UPDATE"),
}));

import { registerModuleCsvImportRoutes } from "../lib/registerModuleCsvImportRoutes.js";

const apps: Array<ReturnType<typeof Fastify>> = [];
const job: BackgroundJobRecord = {
  id: "rate-job",
  moduleId: "rate-test",
  kind: "import",
  status: "running",
  label: "test",
  createdAt: new Date().toISOString(),
};

configureJobEnqueuer({
  getUserJob: vi.fn().mockResolvedValue(null),
  getUserJobPayload: vi.fn().mockResolvedValue(null),
  getUserJobDigest: vi.fn().mockResolvedValue(null),
  enqueueJob: vi.fn().mockResolvedValue(job),
  enqueueCsvExport: vi.fn(),
  retryFailedJob: vi.fn(),
  hasRunner: () => true,
  isQueueUnavailable: () => false,
  isJobLimitError: () => false,
});

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe("shared transfer route rate limits", () => {
  it("applies the artifact rate limit to import enqueue by default", async () => {
    const app = Fastify({ logger: false });
    apps.push(app);
    await app.register(rateLimit, { global: true, max: 100_000, timeWindow: "1 minute" });
    app.addHook("onRequest", async (request) => {
      (request as unknown as { user: unknown }).user = {
        id: 7,
        role: "admin",
        email: "admin@test.com",
      };
      bindRequestTenant("demo");
    });
    registerModuleCsvImportRoutes(app, {
      canWrite: () => true,
      bodySchema: z.object({ rows: z.array(z.any()) }),
      moduleId: "rate-test",
      defaultLabel: "Importing test",
      entityNoun: "item",
      queueAuditAction: "test.import",
      rateLimit: { ...ARTIFACT_RATE_LIMIT, max: 1 },
    });
    await app.ready();

    const first = await app.inject({
      method: "POST",
      url: "/import",
      payload: { rows: [{ a: 1 }] },
    });
    const second = await app.inject({
      method: "POST",
      url: "/import",
      payload: { rows: [{ a: 1 }] },
    });

    expect(first.statusCode).toBe(202);
    expect(second.statusCode).toBe(429);
    expect(second.json()).toMatchObject({ type: "rate_limit_exceeded" });
  });
});
