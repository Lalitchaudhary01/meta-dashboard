import { Queue, type JobsOptions } from "bullmq";
import IORedis from "ioredis";

import { logStructured } from "@/lib/observability/logger";

export const QUEUE_NAMES = {
  OUTBOUND_MESSAGES: "connectflow-outbound-messages",
  OUTBOUND_WEBHOOKS: "connectflow-outbound-webhooks",
  CAMPAIGNS: "connectflow-campaign-processing",
  CAMPAIGN_MESSAGES: "connectflow-campaign-messages",
  SCHEDULED_MESSAGES: "connectflow-scheduled-messages",
  WEBHOOKS: "connectflow-webhook-processing",
  MESSAGE_STATUS: "connectflow-message-status-updates",
  CONTACT_IMPORTS: "connectflow-contact-imports",
  WORKFLOWS: "connectflow-workflow-execution",
  WORKFLOW_STEPS: "connectflow-workflow-steps",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

export function isRedisConfigured(): boolean {
  return Boolean(process.env.REDIS_URL?.trim());
}

let sharedConnection: IORedis | null = null;
const queueRegistry = new Map<QueueName, Queue>();

export function getRedisConnection(): IORedis {
  const url = process.env.REDIS_URL?.trim();
  if (!url) {
    throw new Error("REDIS_URL environment variable is not configured.");
  }
  if (!sharedConnection) {
    const usesTls = url.startsWith("rediss://");
    sharedConnection = new IORedis(url, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      connectTimeout: 10_000,
      ...(usesTls ? { tls: {} } : {}),
      retryStrategy: (times) => Math.min(times * 500, 15_000),
      reconnectOnError: (err) => {
        const targetErrors = ["READONLY", "ECONNRESET", "ETIMEDOUT"];
        return targetErrors.some((msg) => err.message.includes(msg));
      },
    });

    sharedConnection.on("error", (err) => {
      logStructured("error", "redis.connection_error", { error: err.message });
    });
    sharedConnection.on("reconnecting", () => {
      logStructured("warn", "redis.reconnecting");
    });
  }
  return sharedConnection;
}

export async function checkRedisHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  latencyMs: number | null;
}> {
  if (!isRedisConfigured()) {
    return { configured: false, connected: false, latencyMs: null };
  }

  const startedAt = Date.now();
  try {
    const redis = getRedisConnection();
    const res = await Promise.race([
      redis.ping(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Redis ping timeout")), 3_000)
      ),
    ]);
    return {
      configured: true,
      connected: res === "PONG",
      latencyMs: Math.max(1, Date.now() - startedAt),
    };
  } catch {
    return { configured: true, connected: false, latencyMs: null };
  }
}

export async function getQueueHealthMetrics(): Promise<
  Record<
    string,
    {
      waiting: number;
      active: number;
      delayed: number;
      failed: number;
      completed: number;
    }
  >
> {
  if (!isRedisConfigured()) return {};

  const out: Record<
    string,
    {
      waiting: number;
      active: number;
      delayed: number;
      failed: number;
      completed: number;
    }
  > = {};

  for (const name of Object.values(QUEUE_NAMES)) {
    const queue = getQueue(name);
    if (!queue) continue;
    try {
      const counts = await queue.getJobCounts(
        "waiting",
        "active",
        "delayed",
        "failed",
        "completed"
      );
      out[name] = {
        waiting: counts.waiting ?? 0,
        active: counts.active ?? 0,
        delayed: counts.delayed ?? 0,
        failed: counts.failed ?? 0,
        completed: counts.completed ?? 0,
      };
    } catch {
      out[name] = { waiting: 0, active: 0, delayed: 0, failed: 0, completed: 0 };
    }
  }
  return out;
}

export async function closeQueueInfrastructure(): Promise<void> {
  const queues = Array.from(queueRegistry.values());
  queueRegistry.clear();
  await Promise.allSettled(queues.map((q) => q.close()));
  if (sharedConnection) {
    const conn = sharedConnection;
    sharedConnection = null;
    await conn.quit().catch(() => conn.disconnect());
  }
}

export const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: {
    type: "exponential",
    delay: 2000,
  },
  removeOnComplete: { count: 500 },
  removeOnFail: false,
};

export function getQueue(name: QueueName): Queue | null {
  if (!isRedisConfigured()) return null;
  let existing = queueRegistry.get(name);
  if (!existing) {
    existing = new Queue(name, {
      connection: getRedisConnection(),
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
    queueRegistry.set(name, existing);
  }
  return existing;
}

export async function enqueueIdempotentJob<T extends Record<string, unknown>>(
  queueName: QueueName,
  jobName: string,
  payload: T,
  idempotencyKey: string,
  options?: Partial<JobsOptions>
): Promise<{ enqueued: boolean; reason?: string; jobId?: string }> {
  const queue = getQueue(queueName);
  if (!queue) {
    return {
      enqueued: false,
      reason:
        "REDIS_URL not configured. Job persisted to PostgreSQL for worker pickup once Redis is enabled.",
    };
  }

  const job = await queue.add(jobName, payload, {
    ...DEFAULT_JOB_OPTIONS,
    ...options,
    jobId: idempotencyKey,
  });

  return { enqueued: true, jobId: job.id };
}
