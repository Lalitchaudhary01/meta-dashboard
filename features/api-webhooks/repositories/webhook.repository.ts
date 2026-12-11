import type { WebhookDeliveryStatus, WebhookStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function findWebhooksByOrg(params: {
  organizationId: string;
  status?: WebhookStatus;
  search?: string;
}) {
  const q = params.search?.trim();
  return prisma.webhook.findMany({
    where: {
      organizationId: params.organizationId,
      ...(params.status ? { status: params.status } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { endpointUrl: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { deliveries: true } },
      deliveries: {
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { id: true, status: true },
      },
    },
  });
}

export async function findWebhookByIdInOrg(organizationId: string, id: string) {
  return prisma.webhook.findFirst({
    where: { id, organizationId },
    include: {
      _count: { select: { deliveries: true } },
      deliveries: {
        orderBy: { createdAt: "desc" },
        take: 25,
        include: {
          event: { select: { id: true, eventType: true, payload: true } },
        },
      },
    },
  });
}

export async function createWebhookRecord(data: {
  organizationId: string;
  name: string;
  endpointUrl: string;
  encryptedSecret: string;
  secretMasked: string;
  subscribedEvents: string[];
  status: WebhookStatus;
}) {
  return prisma.webhook.create({
    data,
  });
}

export async function updateWebhookInOrg(params: {
  organizationId: string;
  id: string;
  name?: string;
  endpointUrl?: string;
  subscribedEvents?: string[];
  status?: WebhookStatus;
  encryptedSecret?: string;
  secretMasked?: string;
}) {
  const existing = await prisma.webhook.findFirst({
    where: { id: params.id, organizationId: params.organizationId },
  });
  if (!existing) return null;

  return prisma.webhook.update({
    where: { id: existing.id },
    data: {
      ...(params.name !== undefined ? { name: params.name } : {}),
      ...(params.endpointUrl !== undefined ? { endpointUrl: params.endpointUrl } : {}),
      ...(params.subscribedEvents !== undefined
        ? { subscribedEvents: params.subscribedEvents }
        : {}),
      ...(params.status !== undefined
        ? {
            status: params.status,
            ...(params.status === "ENABLED"
              ? { consecutiveFailures: 0, autoDisabledAt: null }
              : {}),
          }
        : {}),
      ...(params.encryptedSecret !== undefined
        ? { encryptedSecret: params.encryptedSecret }
        : {}),
      ...(params.secretMasked !== undefined
        ? { secretMasked: params.secretMasked }
        : {}),
    },
  });
}

export async function deleteWebhookInOrg(organizationId: string, id: string) {
  const existing = await prisma.webhook.findFirst({
    where: { id, organizationId },
    select: { id: true, name: true, endpointUrl: true },
  });
  if (!existing) return null;
  await prisma.webhook.delete({ where: { id: existing.id } });
  return existing;
}

export async function listWebhookDeliveriesInOrg(params: {
  organizationId: string;
  webhookId?: string;
  status?: WebhookDeliveryStatus;
  deadLetterOnly?: boolean;
  page: number;
  pageSize: number;
}) {
  const where = {
    webhook: { organizationId: params.organizationId },
    ...(params.webhookId ? { webhookId: params.webhookId } : {}),
    ...(params.status ? { status: params.status } : {}),
    ...(params.deadLetterOnly ? { isDeadLetter: true } : {}),
  };

  const [totalCount, rows] = await Promise.all([
    prisma.webhookDelivery.count({ where }),
    prisma.webhookDelivery.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
      include: {
        webhook: { select: { id: true, name: true, endpointUrl: true } },
        event: { select: { id: true, eventType: true, payload: true } },
      },
    }),
  ]);

  return { totalCount, rows };
}

export async function findWebhookDeliveryByIdInOrg(
  organizationId: string,
  deliveryRecordId: string
) {
  return prisma.webhookDelivery.findFirst({
    where: {
      id: deliveryRecordId,
      webhook: { organizationId },
    },
    include: {
      webhook: true,
      event: true,
    },
  });
}

export async function getOrgWebhookDeliveryStats30d(organizationId: string) {
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [totalDeliveries, successDeliveries, deadLetters] = await Promise.all([
    prisma.webhookDelivery.count({
      where: { webhook: { organizationId }, createdAt: { gte: monthAgo } },
    }),
    prisma.webhookDelivery.count({
      where: {
        webhook: { organizationId },
        createdAt: { gte: monthAgo },
        status: "SUCCESS",
      },
    }),
    prisma.webhookDelivery.count({
      where: { webhook: { organizationId }, isDeadLetter: true },
    }),
  ]);

  return {
    webhookDeliveries30d: totalDeliveries,
    webhookDeliverySuccessRate:
      totalDeliveries > 0
        ? Math.round((successDeliveries / totalDeliveries) * 1000) / 10
        : 100,
    deadLetterDeliveries: deadLetters,
  };
}
