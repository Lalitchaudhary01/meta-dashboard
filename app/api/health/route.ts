import { NextResponse } from "next/server";

import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { getWhatsAppEnvStatus } from "@/server/integrations/whatsapp";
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

  const waEnv = getWhatsAppEnvStatus();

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
      whatsappCloudApi: {
        configured: waEnv.isConfigured,
        apiVersionConfigured: waEnv.apiVersionValid,
        appSecretConfigured: waEnv.hasAppSecret,
        verifyTokenConfigured: waEnv.hasVerifyToken,
        missingVariables: waEnv.missingVariables,
      },
    },
    { status: 200 }
  );
}
