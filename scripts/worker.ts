import { startBackgroundWorkers } from "../server/queue/processors";

const workers = startBackgroundWorkers();
console.log(
  `ConnectFlow BullMQ background workers started (${workers.length} queues listening).`
);

async function shutdown() {
  await Promise.all(workers.map((w) => w.close()));
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

