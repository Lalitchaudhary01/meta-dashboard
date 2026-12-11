import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function findApiKeysByOrg(params: {
  organizationId: string;
  search?: string;
}) {
  const q = params.search?.trim();
  return prisma.apiKey.findMany({
    where: {
      organizationId: params.organizationId,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { description: { contains: q, mode: "insensitive" } },
              { keyPrefix: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      createdBy: { select: { name: true } },
    },
  });
}

export async function findApiKeyByIdInOrg(
  organizationId: string,
  id: string
) {
  return prisma.apiKey.findFirst({
    where: { id, organizationId },
    include: {
      createdBy: { select: { name: true } },
    },
  });
}

export async function findApiKeyByHashedKey(hashedKey: string) {
  return prisma.apiKey.findUnique({
    where: { hashedKey },
    include: {
      organization: {
        select: { id: true, name: true, slug: true, status: true },
      },
    },
  });
}

export async function createApiKeyRecord(data: {
  organizationId: string;
  name: string;
  description: string | null;
  keyPrefix: string;
  hashedKey: string;
  permissions: string[];
  createdById: string;
  rotatedFromId?: string | null;
  expiresAt: Date | null;
}) {
  return prisma.apiKey.create({
    data: {
      organizationId: data.organizationId,
      name: data.name,
      description: data.description,
      keyPrefix: data.keyPrefix,
      hashedKey: data.hashedKey,
      permissions: data.permissions,
      createdById: data.createdById,
      rotatedFromId: data.rotatedFromId ?? null,
      expiresAt: data.expiresAt,
    },
    include: { createdBy: { select: { name: true } } },
  });
}

export async function revokeAndCloneRotatedApiKey(params: {
  organizationId: string;
  existingId: string;
  newKeyPrefix: string;
  newHashedKey: string;
  actorUserId: string;
  expiresAt: Date | null;
}) {
  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const existing = await tx.apiKey.findFirst({
      where: { id: params.existingId, organizationId: params.organizationId },
    });
    if (!existing) {
      return null;
    }

    await tx.apiKey.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    const created = await tx.apiKey.create({
      data: {
        organizationId: params.organizationId,
        name: existing.name,
        description: existing.description,
        keyPrefix: params.newKeyPrefix,
        hashedKey: params.newHashedKey,
        permissions: existing.permissions,
        createdById: params.actorUserId,
        rotatedFromId: existing.id,
        expiresAt: params.expiresAt,
      },
      include: { createdBy: { select: { name: true } } },
    });

    return { previous: existing, created };
  });
}

export async function revokeApiKeyInOrg(organizationId: string, id: string) {
  const res = await prisma.apiKey.updateMany({
    where: { id, organizationId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return res.count > 0;
}

export async function recordApiKeyHitAndRequestLog(params: {
  organizationId: string;
  apiKeyId: string | null;
  requestId: string;
  method: string;
  endpoint: string;
  statusCode: number;
  durationMs: number;
  errorDetails?: string | null;
}) {
  await prisma.$transaction(async (tx) => {
    if (params.apiKeyId) {
      await tx.apiKey.update({
        where: { id: params.apiKeyId },
        data: {
          usageCount: { increment: 1 },
          lastUsedAt: new Date(),
        },
      });
    }

    await tx.apiRequestLog.create({
      data: {
        organizationId: params.organizationId,
        apiKeyId: params.apiKeyId,
        requestId: params.requestId,
        method: params.method,
        endpoint: params.endpoint,
        statusCode: params.statusCode,
        durationMs: params.durationMs,
        errorDetails: params.errorDetails ?? null,
      },
    });
  });
}

export async function getApiKeyUsageBreakdown(params: {
  organizationId: string;
  keyId: string;
}) {
  const now = Date.now();
  const dayAgo = new Date(now - 24 * 60 * 60 * 1000);
  const monthAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);

  const [last24hRequests, last30dRequests, errorCount30d, recentLogs] =
    await Promise.all([
      prisma.apiRequestLog.count({
        where: {
          organizationId: params.organizationId,
          apiKeyId: params.keyId,
          createdAt: { gte: dayAgo },
        },
      }),
      prisma.apiRequestLog.count({
        where: {
          organizationId: params.organizationId,
          apiKeyId: params.keyId,
          createdAt: { gte: monthAgo },
        },
      }),
      prisma.apiRequestLog.count({
        where: {
          organizationId: params.organizationId,
          apiKeyId: params.keyId,
          createdAt: { gte: monthAgo },
          statusCode: { gte: 400 },
        },
      }),
      prisma.apiRequestLog.findMany({
        where: {
          organizationId: params.organizationId,
          apiKeyId: params.keyId,
        },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

  return { last24hRequests, last30dRequests, errorCount30d, recentLogs };
}

export async function getOrgApiRequestStats30d(organizationId: string) {
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [total, errors, avgAgg] = await Promise.all([
    prisma.apiRequestLog.count({
      where: { organizationId, createdAt: { gte: monthAgo } },
    }),
    prisma.apiRequestLog.count({
      where: {
        organizationId,
        createdAt: { gte: monthAgo },
        statusCode: { gte: 400 },
      },
    }),
    prisma.apiRequestLog.aggregate({
      where: { organizationId, createdAt: { gte: monthAgo } },
      _avg: { durationMs: true },
    }),
  ]);

  return {
    totalRequests30d: total,
    failedRequests30d: errors,
    successfulRequests30d: Math.max(0, total - errors),
    averageLatencyMs: Math.round(avgAgg._avg.durationMs ?? 0),
  };
}
