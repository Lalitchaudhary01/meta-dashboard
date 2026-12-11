import { validateRuntimeEnvironment } from "../lib/config/env";
import { checkDatabaseHealth, prisma } from "../lib/prisma";
import { checkRedisHealth, closeQueueInfrastructure } from "../server/queue";

async function main() {
  const strictProd = process.argv.includes("--strict-prod");
  const checkLive = process.argv.includes("--live");

  const report = validateRuntimeEnvironment(process.env);
  console.log(
    JSON.stringify(
      {
        environment: report.environment,
        valid: report.valid,
        subsystems: report.subsystems,
        errors: report.errors,
        warnings: report.warnings,
      },
      null,
      2
    )
  );

  if (strictProd && !report.valid) {
    process.exitCode = 1;
    return;
  }

  if (checkLive) {
    const [db, redis] = await Promise.all([
      checkDatabaseHealth(),
      checkRedisHealth(),
    ]);
    console.log(
      JSON.stringify(
        {
          liveConnectivity: { database: db, redis },
        },
        null,
        2
      )
    );
    await closeQueueInfrastructure();
    await prisma.$disconnect();
    if (!db.connected || (redis.configured && !redis.connected)) {
      process.exitCode = 1;
    }
  }
}

void main().catch((err) => {
  console.error("env-check failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
