import {
  Prisma,
  type SubscriptionStatus,
  type UsageMetricType,
} from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getPaymentProviderConfig } from "@/server/integrations/payments";
export {
  createBillingNotificationForOrg,
  currentBillingPeriodKey,
  findOrInitializeSubscription,
} from "../repositories/billing.repository";
import {
  createBillingNotificationForOrg,
  currentBillingPeriodKey,
  findOrInitializeSubscription,
} from "../repositories/billing.repository";

export class PlanLimitExceededError extends Error {
  readonly code = "PLAN_LIMIT_EXCEEDED";
  readonly metric: string;
  readonly current: number;
  readonly limit: number;

  constructor(metric: string, current: number, limit: number, message: string) {
    super(message);
    this.name = "PlanLimitExceededError";
    this.metric = metric;
    this.current = current;
    this.limit = limit;
  }
}

export function isSubscriptionEntitled(params: {
  status: SubscriptionStatus;
  gracePeriodEndsAt: Date | null;
  now?: Date;
}): boolean {
  const now = params.now ?? new Date();
  if (params.status === "ACTIVE" || params.status === "TRIALING") {
    return true;
  }
  if (
    params.status === "PAST_DUE" &&
    params.gracePeriodEndsAt &&
    params.gracePeriodEndsAt.getTime() > now.getTime()
  ) {
    return true;
  }
  return false;
}

export function evaluateQuotaUtilization(params: {
  used: number;
  limit: number | null;
  requestedDelta?: number;
  warningPercent?: number;
}) {
  const delta = params.requestedDelta ?? 0;
  const warningThresholdPct = params.warningPercent ?? 80;
  if (params.limit === null || params.limit <= 0) {
    return {
      allowed: params.limit === 0 ? params.used + delta <= 0 : true,
      remaining: params.limit === 0 ? 0 : null,
      percentUsed: params.limit === 0 && params.used > 0 ? 100 : 0,
      warningReached: false,
      limitReached: params.limit === 0 && params.used + delta > 0,
    };
  }

  const projected = params.used + delta;
  const percentUsed = Math.min(
    100,
    Math.round((params.used / params.limit) * 100)
  );
  return {
    allowed: projected <= params.limit,
    remaining: Math.max(0, params.limit - params.used),
    percentUsed,
    warningReached: percentUsed >= warningThresholdPct,
    limitReached: params.used >= params.limit,
  };
}

/**
 * Records a usage event idempotently and updates the monthly counter atomically.
 * Emits at most ONE 80% warning notification and ONE 100% exhaustion notification per period/metric.
 */
export async function recordUsageEventIdempotent(params: {
  organizationId: string;
  metric: UsageMetricType;
  quantity?: number;
  idempotencyKey: string;
  limitForAlert?: number;
  metadata?: Record<string, unknown>;
  now?: Date;
}): Promise<{ recorded: boolean; duplicate: boolean; newCount?: number }> {
  const quantity = Math.max(1, params.quantity ?? 1);
  const now = params.now ?? new Date();
  const periodKey = currentBillingPeriodKey(now);

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.usageEvent.create({
        data: {
          organizationId: params.organizationId,
          metric: params.metric,
          quantity,
          idempotencyKey: params.idempotencyKey,
          periodKey,
          metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
        },
      });

      const counter = await tx.monthlyUsageCounter.upsert({
        where: {
          organizationId_periodKey_metric: {
            organizationId: params.organizationId,
            periodKey,
            metric: params.metric,
          },
        },
        update: {
          count: { increment: quantity },
        },
        create: {
          organizationId: params.organizationId,
          periodKey,
          metric: params.metric,
          count: quantity,
        },
      });

      return counter;
    });

    if (params.limitForAlert && params.limitForAlert > 0) {
      const pct = (result.count / params.limitForAlert) * 100;
      if (pct >= 80 && !result.warned80At) {
        const claimed = await prisma.monthlyUsageCounter.updateMany({
          where: { id: result.id, warned80At: null },
          data: { warned80At: now },
        });
        if (claimed.count === 1) {
          await createBillingNotificationForOrg({
            organizationId: params.organizationId,
            title: "Usage Warning: 80% Quota Reached",
            description: `${params.metric} reached ${Math.round(pct)}% (${result.count.toLocaleString()} / ${params.limitForAlert.toLocaleString()}) for ${periodKey}.`,
          });
        }
      }
      if (pct >= 100 && !result.warned100At) {
        const claimed = await prisma.monthlyUsageCounter.updateMany({
          where: { id: result.id, warned100At: null },
          data: { warned100At: now },
        });
        if (claimed.count === 1) {
          await createBillingNotificationForOrg({
            organizationId: params.organizationId,
            title: "Usage Limit Reached (100%)",
            description: `${params.metric} reached 100% of your monthly plan limit (${params.limitForAlert.toLocaleString()}) for ${periodKey}. Upgrade your plan to avoid outbound throttling.`,
          });
        }
      }
    }

    return { recorded: true, duplicate: false, newCount: result.count };
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return { recorded: false, duplicate: true };
    }
    throw err;
  }
}

export async function getActiveSubscriptionAndEntitlement(organizationId: string) {
  const sub = await findOrInitializeSubscription(organizationId);
  const graceDays = getPaymentProviderConfig().graceDays;
  const effectiveGrace =
    sub.gracePeriodEndsAt ??
    (sub.status === "PAST_DUE"
      ? new Date(sub.currentPeriodEnd.getTime() + graceDays * 24 * 60 * 60 * 1000)
      : null);

  if (
    !isSubscriptionEntitled({
      status: sub.status,
      gracePeriodEndsAt: effectiveGrace,
    })
  ) {
    throw new PlanLimitExceededError(
      "SUBSCRIPTION_STATUS",
      0,
      0,
      `Your organization subscription is currently ${sub.status}. Renew or resume an active plan to perform this action.`
    );
  }
  return sub;
}

export async function assertCanAddTeamMember(organizationId: string) {
  const sub = await getActiveSubscriptionAndEntitlement(organizationId);
  const limit = sub.plan.maxTeamMembers;

  await prisma.$transaction(
    async (tx) => {
      const [members, pendingInvites] = await Promise.all([
        tx.organizationMember.count({
          where: { organizationId, status: "ACTIVE" },
        }),
        tx.invitation.count({
          where: { organizationId, status: "PENDING" },
        }),
      ]);
      const current = members + pendingInvites;
      if (current >= limit) {
        throw new PlanLimitExceededError(
          "TEAM_MEMBERS",
          current,
          limit,
          `Team member limit reached (${current}/${limit} seats on ${sub.plan.name} plan). Upgrade your subscription to invite additional members.`
        );
      }
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

export async function assertCanCreateWhatsAppAccount(organizationId: string) {
  const sub = await getActiveSubscriptionAndEntitlement(organizationId);
  const limit = sub.plan.maxWhatsappAccounts;

  await prisma.$transaction(
    async (tx) => {
      const current = await tx.whatsAppAccount.count({
        where: { organizationId },
      });
      if (current >= limit) {
        throw new PlanLimitExceededError(
          "WHATSAPP_ACCOUNTS",
          current,
          limit,
          `WhatsApp Business Account limit reached (${current}/${limit} accounts on ${sub.plan.name} plan). Upgrade your plan to connect another number.`
        );
      }
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

export async function assertCanCreateContacts(
  organizationId: string,
  requestedAdditions = 1
) {
  const sub = await getActiveSubscriptionAndEntitlement(organizationId);
  const limit = sub.plan.maxContacts;

  await prisma.$transaction(
    async (tx) => {
      const current = await tx.contact.count({
        where: { organizationId, deletedAt: null },
      });
      if (current + requestedAdditions > limit) {
        throw new PlanLimitExceededError(
          "CONTACTS",
          current,
          limit,
          `Contact limit exceeded (${current}/${limit} on ${sub.plan.name} plan). Upgrade your plan to store more contacts.`
        );
      }
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

export async function assertCanLaunchCampaign(
  organizationId: string,
  expectedRecipientsCount: number
) {
  const sub = await getActiveSubscriptionAndEntitlement(organizationId);
  const periodKey = currentBillingPeriodKey();

  await prisma.$transaction(
    async (tx) => {
      const [activeCampaigns, counter] = await Promise.all([
        tx.campaign.count({
          where: {
            organizationId,
            status: { in: ["PROCESSING", "QUEUED", "SCHEDULED", "RUNNING"] },
          },
        }),
        tx.monthlyUsageCounter.findUnique({
          where: {
            organizationId_periodKey_metric: {
              organizationId,
              periodKey,
              metric: "OUTBOUND_MESSAGES",
            },
          },
        }),
      ]);

      if (activeCampaigns >= sub.plan.maxActiveCampaigns) {
        throw new PlanLimitExceededError(
          "CAMPAIGNS",
          activeCampaigns,
          sub.plan.maxActiveCampaigns,
          `Active campaign limit reached (${activeCampaigns}/${sub.plan.maxActiveCampaigns} on ${sub.plan.name} plan). Complete or pause existing campaigns, or upgrade your plan.`
        );
      }

      const sentSoFar = counter?.count ?? 0;
      if (
        expectedRecipientsCount > 0 &&
        sentSoFar + expectedRecipientsCount > sub.plan.monthlyMessageLimit
      ) {
        throw new PlanLimitExceededError(
          "OUTBOUND_MESSAGES",
          sentSoFar,
          sub.plan.monthlyMessageLimit,
          `Monthly outbound message quota insufficient for campaign (${sentSoFar}/${sub.plan.monthlyMessageLimit} used, need ${expectedRecipientsCount}). Upgrade your plan before launching.`
        );
      }
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

export async function assertCanActivateWorkflow(organizationId: string) {
  const sub = await getActiveSubscriptionAndEntitlement(organizationId);
  const limit = sub.plan.maxActiveWorkflows;

  await prisma.$transaction(
    async (tx) => {
      const current = await tx.workflow.count({
        where: { organizationId, status: "ACTIVE" },
      });
      if (current >= limit) {
        throw new PlanLimitExceededError(
          "WORKFLOWS",
          current,
          limit,
          `Active workflow limit reached (${current}/${limit} on ${sub.plan.name} plan). Pause another workflow or upgrade your subscription.`
        );
      }
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

export async function assertCanSendOutboundMessage(
  organizationId: string,
  messageCount = 1
) {
  const sub = await getActiveSubscriptionAndEntitlement(organizationId);
  const periodKey = currentBillingPeriodKey();
  const limit = sub.plan.monthlyMessageLimit;

  const counter = await prisma.monthlyUsageCounter.findUnique({
    where: {
      organizationId_periodKey_metric: {
        organizationId,
        periodKey,
        metric: "OUTBOUND_MESSAGES",
      },
    },
  });
  const used = counter?.count ?? 0;
  if (used + messageCount > limit) {
    throw new PlanLimitExceededError(
      "OUTBOUND_MESSAGES",
      used,
      limit,
      `Monthly outbound WhatsApp quota exhausted (${used}/${limit} on ${sub.plan.name} plan). Inbound messages remain unaffected; upgrade your plan to resume outbound sending.`
    );
  }
  return { limit, used };
}

export async function assertCanUseApi(organizationId: string) {
  const sub = await getActiveSubscriptionAndEntitlement(organizationId);
  if (!sub.plan.apiAccess) {
    throw new PlanLimitExceededError(
      "API_REQUESTS",
      0,
      0,
      `REST API & webhook developer access is not enabled on the ${sub.plan.name} plan. Upgrade to Starter or higher.`
    );
  }
  const periodKey = currentBillingPeriodKey();
  const counter = await prisma.monthlyUsageCounter.findUnique({
    where: {
      organizationId_periodKey_metric: {
        organizationId,
        periodKey,
        metric: "API_REQUESTS",
      },
    },
  });
  const used = counter?.count ?? 0;
  if (used >= sub.plan.monthlyApiLimit) {
    throw new PlanLimitExceededError(
      "API_REQUESTS",
      used,
      sub.plan.monthlyApiLimit,
      `Monthly API request quota reached (${used}/${sub.plan.monthlyApiLimit}). Upgrade your plan for higher throughput.`
    );
  }
}

export async function recordOutboundMessageUsage(params: {
  organizationId: string;
  idempotencyKey: string;
  quantity?: number;
}) {
  const sub = await findOrInitializeSubscription(params.organizationId);
  return recordUsageEventIdempotent({
    organizationId: params.organizationId,
    metric: "OUTBOUND_MESSAGES",
    quantity: params.quantity ?? 1,
    idempotencyKey: params.idempotencyKey,
    limitForAlert: sub.plan.monthlyMessageLimit,
  });
}

export async function recordInboundMessageUsage(params: {
  organizationId: string;
  idempotencyKey: string;
}) {
  return recordUsageEventIdempotent({
    organizationId: params.organizationId,
    metric: "INBOUND_MESSAGES",
    quantity: 1,
    idempotencyKey: params.idempotencyKey,
  });
}
