import { activeDb } from "@mms/db/client";
import { workspaces } from "@mms/db/schema/platform";
import { runWithTenant } from "@mms/be-core/http";
import { mapWithConcurrency } from "@mms/be-core/queues/concurrencyLimiter";
import {
  LEADER_LOCK_EXPORT_ARTIFACT_PURGE,
  tryAcquireLeaderLease,
  type LeaderLease,
} from "@mms/be-core/queues/leaderElection";
import { purgeExpiredExportArtifacts } from "./exportArtifactService.js";

const DEFAULT_PURGE_INTERVAL_MS = 60 * 60 * 1000; // 1 hour
const DEFAULT_PURGE_CONCURRENCY = 3;

interface PurgeSchedulerLog {
  info: (obj: unknown, msg?: string) => void;
  warn: (obj: unknown, msg?: string) => void;
}

export interface ExportArtifactPurgeSchedulerOptions {
  intervalMs?: number;
  runImmediate?: boolean;
  concurrency?: number;
}

/** One sweep over active workspaces. Exported for focused tests and scripts. */
export async function purgeExpiredExportArtifactsAcrossTenants(
  log: PurgeSchedulerLog,
  concurrency = DEFAULT_PURGE_CONCURRENCY,
): Promise<number> {
  const db = activeDb();
  const tenants = await db.select({ subdomain: workspaces.subdomain }).from(workspaces);
  const results = await mapWithConcurrency(
    tenants.map((tenant) => tenant.subdomain),
    Math.max(1, concurrency),
    (subdomain) =>
      runWithTenant(subdomain, async () => {
        const removed = await purgeExpiredExportArtifacts();
        return { subdomain, removed };
      }),
  );

  let removedTotal = 0;
  for (const result of results) {
    if (result.status === "rejected") {
      log.warn({ err: result.reason }, "Export artifact purge failed for a tenant");
      continue;
    }
    removedTotal += result.value.removed;
  }
  return removedTotal;
}

/**
 * Periodically removes expired export artifacts from every workspace. The
 * registry is already pruned on access; this sweep guarantees artifacts that are
 * never read again still release their blobs. Runs in-process like the other
 * retention schedulers, guarded by a Postgres leader lease so replicas do not
 * duplicate the sweep.
 */
export function startExportArtifactPurgeScheduler(
  log: PurgeSchedulerLog,
  options?: ExportArtifactPurgeSchedulerOptions,
): () => void {
  const intervalMs = options?.intervalMs ?? DEFAULT_PURGE_INTERVAL_MS;
  const concurrency = Math.max(1, options?.concurrency ?? DEFAULT_PURGE_CONCURRENCY);
  let leaderLease: LeaderLease | null = null;

  const ensureLeadership = async (): Promise<boolean> => {
    if (leaderLease?.isHeld()) return true;
    leaderLease = await tryAcquireLeaderLease(LEADER_LOCK_EXPORT_ARTIFACT_PURGE);
    return leaderLease !== null;
  };

  const tick = async (): Promise<void> => {
    try {
      if (!(await ensureLeadership())) return;
      const removed = await purgeExpiredExportArtifactsAcrossTenants(log, concurrency);
      log.info({ removed }, "Export artifact purge sweep completed");
    } catch (error) {
      log.warn({ err: error }, "Export artifact purge scheduler run failed");
    }
  };

  if (options?.runImmediate) void tick();
  const timer = setInterval(() => void tick(), intervalMs);
  timer.unref?.();

  log.info({ intervalMs, concurrency }, "Export artifact purge scheduler started");

  return () => {
    clearInterval(timer);
    void leaderLease?.release();
  };
}
