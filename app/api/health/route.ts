import { NextResponse } from "next/server";

import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { isRedisConfigured } from "@/server/queue";

export async function GET() {
  const dbConfigured = isDatabaseConfigured();
  let dbConnected = false;

  if (dbConfigured) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbConnected = true;
    } catch {
      dbConnected = false;
    }
  }

  return NextResponse.json(
    {
      status: dbConnected ? "healthy" : "degraded",
      database: {
        configured: dbConfigured,
        connected: dbConnected,
      },
      redis: {
        configured: isRedisConfigured(),
      },
      metaCloudApi: {
        appSecretConfigured: Boolean(process.env.META_APP_SECRET?.trim()),
        verifyTokenConfigured: Boolean(
          process.env.META_WEBHOOK_VERIFY_TOKEN?.trim()
        ),
      },
    },
    { status: 200 }
  );
}

