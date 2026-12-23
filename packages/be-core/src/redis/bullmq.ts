export interface BullMQConnectionOptions {
  host: string;
  port: number;
  password?: string;
  username?: string;
  db?: number;
  tls?: { servername?: string } | Record<string, never>;
  maxRetriesPerRequest: null;
  enableReadyCheck: boolean;
  connectTimeout: number;
  keepAlive: number;
  disconnectTimeout: number;
  retryStrategy: (times: number) => number;
}

/**
 * SSOT connection options for BullMQ queues and workers.
 * Enforces `maxRetriesPerRequest: null` and aggressive reconnect backoff.
 */
export function getBullMQConnectionOptions(): BullMQConnectionOptions {
  const redisUrl = process.env.REDIS_URL || "redis://127.0.0.1:6379";
  try {
    const url = new URL(redisUrl);
    const dbMatch = /^\/(\d+)$/.exec(url.pathname);
    return {
      host: url.hostname || "127.0.0.1",
      port: url.port ? Number.parseInt(url.port, 10) : 6379,
      password: url.password || undefined,
      username: url.username || undefined,
      ...(dbMatch ? { db: Number.parseInt(dbMatch[1], 10) } : {}),
      ...(url.protocol === "rediss:"
        ? { tls: url.hostname ? { servername: url.hostname } : {} }
        : {}),
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      connectTimeout: 5000,
      keepAlive: 30000,
      disconnectTimeout: 2000,
      retryStrategy(times: number) {
        return Math.min(times * 150 + Math.floor(Math.random() * 50), 30_000);
      },
    };
  } catch {
    return {
      host: "127.0.0.1",
      port: 6379,
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      connectTimeout: 5000,
      keepAlive: 30000,
      disconnectTimeout: 2000,
      retryStrategy(times: number) {
        return Math.min(times * 150 + Math.floor(Math.random() * 50), 30_000);
      },
    };
  }
}

/**
 * Fixed namespace appended to every MMS queue prefix. A process that shares the Redis server
 * but runs other or older code (default BullMQ prefix `bull`) can no longer take MMS jobs.
 */
export const MMS_QUEUE_NAMESPACE = "mmsv2";

/** BullMQ key prefix, isolated per environment/deployment: `<QUEUE_PREFIX|bull>:mmsv2`. */
export function getQueuePrefix(): string {
  const base = process.env.QUEUE_PREFIX?.trim() || "bull";
  return `${base}:${MMS_QUEUE_NAMESPACE}`;
}
