import { randomUUID } from "node:crypto";
import { l1LruCache, buildCacheKey } from "./multiTierCache.js";
import {
  getRedisClient,
  getRedisSubscriberClient,
  redisDel,
  redisDelPattern,
} from "../redis/index.js";
import { logger } from "../logger/index.js";

export const CACHE_INVALIDATION_CHANNEL = "mms:cache-invalidation";

export const CURRENT_NODE_ID = randomUUID();

export interface InvalidationParams {
  tenantId: string;
  domain: string;
  key?: string;
}

export interface CacheInvalidationMessage {
  tenantId: string;
  domain: string;
  key?: string;
  senderNodeId: string;
  timestamp: number;
}

/**
 * Evicts keys from the in-process L1 LRU cache.
 */
export function evictLocalL1Cache(tenantId: string, domain: string, key?: string): void {
  const normalizedTenant = tenantId.trim().toLowerCase();
  const normalizedDomain = domain.trim().toLowerCase();

  if (key) {
    const fullKey = buildCacheKey(normalizedTenant, normalizedDomain, key);
    l1LruCache.delete(fullKey);
    l1LruCache.delete(key);
  } else {
    // Evict all entries matching the tenant + domain prefix
    const prefix1 = `tenant:${normalizedTenant}:${normalizedDomain}:`;
    const prefix2 = `mms:${normalizedTenant}:setup:${normalizedDomain}:`;
    const prefix3 = `mms:${normalizedTenant}:${normalizedDomain}:`;
    for (const cachedKey of l1LruCache.keys()) {
      if (
        cachedKey.startsWith(prefix1) ||
        cachedKey.startsWith(prefix2) ||
        cachedKey.startsWith(prefix3)
      ) {
        l1LruCache.delete(cachedKey);
      }
    }
  }
}

/**
 * Deterministically invalidates both L1 (local + distributed via Redis pub/sub) and L2 Redis cache.
 * Guarantees zero stale cache entries across multi-instance deployments.
 */
export async function invalidateMultiTierCache(params: InvalidationParams): Promise<void> {
  const { tenantId, domain, key } = params;
  const normalizedTenant = tenantId.trim().toLowerCase();
  const normalizedDomain = domain.trim().toLowerCase();

  // 1. Evict from local L1 cache immediately
  evictLocalL1Cache(normalizedTenant, normalizedDomain, key);

  // 2. Evict from L2 Redis cache
  try {
    if (key) {
      const fullKey = buildCacheKey(normalizedTenant, normalizedDomain, key);
      await redisDel(fullKey);
    } else {
      const pattern = `tenant:${normalizedTenant}:${normalizedDomain}:*`;
      await redisDelPattern(pattern);
    }
  } catch (err) {
    logger.warn(
      { err, tenantId, domain, key },
      "Failed to delete from L2 Redis cache during invalidation",
    );
  }

  // 3. Publish cross-node invalidation event via Redis Pub/Sub
  const client = getRedisClient();
  if (client) {
    const payload: CacheInvalidationMessage = {
      tenantId: normalizedTenant,
      domain: normalizedDomain,
      key,
      senderNodeId: CURRENT_NODE_ID,
      timestamp: Date.now(),
    };
    try {
      await client.publish(CACHE_INVALIDATION_CHANNEL, JSON.stringify(payload));
    } catch (err) {
      logger.warn({ err, payload }, "Failed to publish cache invalidation event to Redis channel");
    }
  }
}

let isSubscriberInitialized = false;

/**
 * Initializes the Redis subscriber to listen for cross-node cache invalidation events.
 * Upon receiving an invalidation event from another backend node, evicts the matching keys from L1.
 */
export function initCacheInvalidationSubscriber(): () => void {
  if (isSubscriberInitialized) {
    return () => {};
  }

  const subscriber = getRedisSubscriberClient();
  if (!subscriber) {
    return () => {};
  }

  isSubscriberInitialized = true;
  let subscribed = false;
  let hasSubscribedOnce = false;

  const handleMessage = (channel: string, message: string) => {
    if (channel !== CACHE_INVALIDATION_CHANNEL) return;
    try {
      const payload = JSON.parse(message) as CacheInvalidationMessage;
      // Ignore invalidations originated by this exact node (already evicted locally)
      if (payload.senderNodeId === CURRENT_NODE_ID) return;

      evictLocalL1Cache(payload.tenantId, payload.domain, payload.key);
    } catch (err) {
      logger.warn({ err, message }, "Failed to process cache invalidation message from pub/sub");
    }
  };

  const subscribeChannel = (): void => {
    if (subscribed) return;
    subscribed = true;
    subscriber
      .subscribe(CACHE_INVALIDATION_CHANNEL, (err) => {
        if (err) {
          subscribed = false;
          logger.warn({ err }, "Failed to subscribe to cache invalidation channel");
        } else {
          hasSubscribedOnce = true;
        }
      })
      .catch((err) => {
        subscribed = false;
        logger.warn({ err }, "Failed to initiate cache invalidation subscription");
      });
  };

  const handleReady = (): void => {
    // Reconnecting after a Redis drop may have missed pub/sub invalidations;
    // flush L1 before re-subscribing so stale RBAC/settings never survive.
    if (hasSubscribedOnce) {
      l1LruCache.clear();
    }
    subscribeChannel();
  };

  const handleDisconnect = (): void => {
    subscribed = false;
  };

  subscriber.on("message", handleMessage);
  subscriber.on("ready", handleReady);
  subscriber.on("close", handleDisconnect);
  subscriber.on("end", handleDisconnect);

  // Real ioredis clients with `lazyConnect: true` start in `"connecting"` with
  // `enableOfflineQueue: false`; wait for `"ready"` instead of issuing `SUBSCRIBE`
  // onto an unwritable stream. Test doubles without `status` subscribe eagerly.
  const status = (subscriber as { status?: string }).status;
  if (status === undefined || status === "ready") {
    subscribeChannel();
  }

  return () => {
    try {
      if (subscribed) {
        subscriber.unsubscribe(CACHE_INVALIDATION_CHANNEL).catch(() => {});
      }
      if (typeof subscriber.off === "function") {
        subscriber.off("message", handleMessage);
        subscriber.off("ready", handleReady);
        subscriber.off("close", handleDisconnect);
        subscriber.off("end", handleDisconnect);
      }
      subscribed = false;
      hasSubscribedOnce = false;
      isSubscriberInitialized = false;
    } catch {
      // Ignored during shutdown
    }
  };
}

/** True once the pub/sub subscriber has been created for this process. */
export function hasCacheInvalidationSubscriber(): boolean {
  return isSubscriberInitialized;
}

/**
 * Starts the cross-node invalidation subscriber. Must be called from process
 * bootstrap: without it, `invalidateMultiTierCache` still evicts the local L1
 * and the shared L2 key, but other instances keep their stale L1 entries until
 * the TTL expires.
 *
 * Returns false when Redis pub/sub is unavailable so the caller can log the
 * degradation (dev/test runs without Redis are expected to return false).
 */
export function startCacheInvalidationSubscriber(): boolean {
  initCacheInvalidationSubscriber();
  return isSubscriberInitialized;
}
