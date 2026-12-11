import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { getSessionContext } from "@/lib/auth";
import { validateRuntimeEnvironment } from "@/lib/config/env";
import { hasPermission } from "@/lib/permissions";
import { checkDatabaseHealth, prisma } from "@/lib/prisma";
import { getPaymentProviderConfig } from "@/server/integrations/payments";
import { getWhatsAppEnvStatus } from "@/server/integrations/whatsapp";
import { checkRedisHealth, getQueueHealthMetrics } from "@/server/queue";

function hasAuthorizedHealthToken(request: NextRequest): boolean {
  const expected = process.env.HEALTH_CHECK_TOKEN?.trim();
  if (!expected) return false;
  const auth = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  const provided = match?.[1]?.trim();
  if (!provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: NextRequest) {
  const [db, redis] = await Promise.all([
    checkDatabaseHealth(),
    checkRedisHealth(),
  ]);

  const waEnv = getWhatsAppEnvStatus();
  const payCfg = getPaymentProviderConfig();

  let includeDiagnostics = hasAuthorizedHealthToken(request);
  if (!includeDiagnostics) {
    const session = await getSessionContext().catch(() => null);
    if (session && hasPermission(session.permissions, "activity.view")) {
      includeDiagnostics = true;
    }
  }

  const healthy =
    db.connected && (!redis.configured || redis.connected);

  if (!includeDiagnostics) {
    return NextResponse.json(
      {
        status: healthy ? "healthy" : "degraded",
        database: {
          configured: db.configured,
          connected: db.connected,
          latencyMs: db.latencyMs,
        },
        redis: {
          configured: redis.configured,
          connected: redis.connected,
          latencyMs: redis.latencyMs,
        },
        whatsappCloudApi: {
          configured: waEnv.isConfigured,
        },
        payments: {
          configured: payCfg.configured,
        },
        timestamp: new Date().toISOString(),
      },
      {
        status: db.connected ? 200 : 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const [queues, recentFailures] = await Promise.all([
    getQueueHealthMetrics(),
    db.connected
      ? Promise.all([
          prisma.webhookDelivery.count({
            where: { isDeadLetter: true },
          }),
          prisma.webhookEvent.count({
            where: {
              source: "meta_whatsapp",
              processedAt: null,
              createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
            },
          }),
          prisma.webhookEvent.count({
            where: {
              source: { startsWith: "billing_" },
              processedAt: null,
              createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
            },
          }),
        ]).then(([deadLetterWebhooks, unprocessedWhatsAppEvents24h, unprocessedBillingEvents24h]) => ({
          deadLetterWebhooks,
          unprocessedWhatsAppEvents24h,
          unprocessedBillingEvents24h,
        }))
      : Promise.resolve(null),
  ]);

  const envReport = validateRuntimeEnvironment();

  return NextResponse.json(
    {
      status: healthy ? "healthy" : "degraded",
      database: db,
      redis,
      whatsappCloudApi: {
        configured: waEnv.isConfigured,
        apiVersionConfigured: waEnv.apiVersionValid,
      },
      payments: {
        configured: payCfg.configured,
        provider: payCfg.provider,
      },
      diagnostics: {
        environmentValid: envReport.valid,
        warningCount: envReport.warnings.length,
        queues,
        failureMetrics: recentFailures,
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: db.connected ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
