import { getRedisConnection, isRedisConfigured } from "@/server/queue";

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const MAX_MEMORY_BUCKETS = 10_000;
const memoryBuckets = new Map<string, RateLimitBucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function pruneMemoryBuckets(now: number): void {
  if (memoryBuckets.size < MAX_MEMORY_BUCKETS) return;
  for (const [k, bucket] of memoryBuckets) {
    if (bucket.resetAt <= now) {
      memoryBuckets.delete(k);
    }
  }
  while (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
    const oldestKey = memoryBuckets.keys().next().value;
    if (oldestKey === undefined) break;
    memoryBuckets.delete(oldestKey);
  }
}

/**
 * Bounded process-memory fixed-window rate limiter.
 * Prevents unbounded memory growth under high-cardinality key attacks.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const existing = memoryBuckets.get(key);

  if (!existing || existing.resetAt <= now) {
    pruneMemoryBuckets(now);
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      retryAfterSeconds: 0,
    };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    retryAfterSeconds: 0,
  };
}

/**
 * Distributed Redis-backed fixed-window rate limiter when REDIS_URL is configured,
 * falling back cleanly to the bounded process-memory limiter otherwise.
 */
export async function checkRateLimitDistributed(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<RateLimitResult> {
  if (!isRedisConfigured()) {
    return checkRateLimit(key, maxRequests, windowMs);
  }

  try {
    const redis = getRedisConnection();
    const redisKey = `cf:rl:${key}`;
    const count = await redis.incr(redisKey);
    if (count === 1) {
      await redis.pexpire(redisKey, windowMs);
    }
    if (count > maxRequests) {
      const pttl = await redis.pttl(redisKey);
      const retryMs = pttl > 0 ? pttl : windowMs;
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(retryMs / 1000)),
      };
    }
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - count),
      retryAfterSeconds: 0,
    };
  } catch {
    // Graceful fallback ensures a transient Redis outage does not lock out all traffic.
    return checkRateLimit(key, maxRequests, windowMs);
  }
}
