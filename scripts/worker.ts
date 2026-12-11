import { assertProductionEnvironment } from "../lib/config/env";
import { logStructured } from "../lib/observability/logger";
import { prisma } from "../lib/prisma";
import {
  closeQueueInfrastructure,
  enqueueIdempotentJob,
  QUEUE_NAMES,
} from "../server/queue";
import { startBackgroundWorkers } from "../server/queue/processors";

const SWEEP_INTERVAL_MS = 30_000;

async function runPendingDispatchSweep(): Promise<void> {
  const now = new Date();

  try {
    // 1. Enqueue due scheduled messages
    const dueScheduled = await prisma.scheduledMessage.findMany({
      where: {
        status: "SCHEDULED",
        scheduledAt: { lte: now },
      },
      select: { id: true },
      take: 50,
    });

    for (const item of dueScheduled) {
      await enqueueIdempotentJob(
        QUEUE_NAMES.SCHEDULED_MESSAGES,
        "process-scheduled-message",
        { scheduledMessageId: item.id },
        `sched:${item.id}`
      );
    }

    // 2. Pick up pending outbound webhooks created while Redis was temporarily unavailable
    const pendingDeliveries = await prisma.webhookDelivery.findMany({
      where: {
        status: "PENDING",
        isDeadLetter: false,
        attemptCount: 0,
        createdAt: { lte: new Date(Date.now() - 10_000) },
      },
      select: { id: true },
      take: 50,
    });

    for (const del of pendingDeliveries) {
      await enqueueIdempotentJob(
        QUEUE_NAMES.OUTBOUND_WEBHOOKS,
        "deliver-outbound-webhook",
        { deliveryRecordId: del.id },
        `whd:${del.id}:sweep`,
        {
          attempts: 5,
          backoff: { type: "exponential", delay: 5_000 },
          removeOnFail: false,
        }
      );
    }
  } catch (err) {
    logStructured("error", "worker.sweep_failed", { error: err });
  }
}

async function main() {
  const envReport = assertProductionEnvironment();
  if (!envReport.subsystems.redis) {
    throw new Error(
      "REDIS_URL is required to start persistent ConnectFlow BullMQ background workers."
    );
  }

  const workers = startBackgroundWorkers();
  for (const worker of workers) {
    worker.on("failed", (job, err) => {
      logStructured("error", "worker.job_failed", {
        queue: worker.name,
        jobId: job?.id ?? null,
        jobName: job?.name ?? null,
        attemptsMade: job?.attemptsMade ?? 0,
        error: err.message,
      });
    });

    worker.on("error", (err) => {
      logStructured("error", "worker.runtime_error", {
        queue: worker.name,
        error: err.message,
      });
    });
  }

  logStructured("info", "worker.started", {
    queueCount: workers.length,
    queues: workers.map((w) => w.name),
  });

  await runPendingDispatchSweep();
  const sweepTimer = setInterval(() => {
    void runPendingDispatchSweep();
  }, SWEEP_INTERVAL_MS);
  sweepTimer.unref();

  let shuttingDown = false;
  async function shutdown(signal: string) {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(sweepTimer);
    logStructured("info", "worker.shutting_down", { signal });

    await Promise.allSettled(workers.map((w) => w.close()));
    await closeQueueInfrastructure();
    await prisma.$disconnect();

    logStructured("info", "worker.stopped", { signal });
    process.exit(0);
  }

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("unhandledRejection", (reason) => {
    logStructured("error", "worker.unhandled_rejection", { error: reason });
  });
  process.on("uncaughtException", (err) => {
    logStructured("error", "worker.uncaught_exception", { error: err });
    void shutdown("uncaughtException");
  });
}

void main().catch((err) => {
  logStructured("error", "worker.startup_failed", { error: err });
  process.exit(1);
});
