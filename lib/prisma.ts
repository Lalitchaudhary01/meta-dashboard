import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Verifies live PostgreSQL connectivity cleanly and measures roundtrip query latency.
 */
export async function checkDatabaseHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  latencyMs: number | null;
}> {
  const configured = isDatabaseConfigured();
  if (!configured) {
    return { configured: false, connected: false, latencyMs: null };
  }

  const startedAt = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      configured: true,
      connected: true,
      latencyMs: Math.max(1, Date.now() - startedAt),
    };
  } catch {
    return {
      configured: true,
      connected: false,
      latencyMs: null,
    };
  }
}
