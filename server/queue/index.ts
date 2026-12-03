import { Queue, type JobsOptions } from "bullmq";
import IORedis from "ioredis";

export const QUEUE_NAMES = {
  OUTBOUND_MESSAGES: "connectflow-outbound-messages",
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
    sharedConnection = new IORedis(url, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    });
  }
  return sharedConnection;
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

