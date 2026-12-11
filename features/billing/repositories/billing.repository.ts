import {
  BillingInterval,
  Prisma,
  SubscriptionPlanTier,
  SubscriptionStatus,
  UsageMetricType,
} from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { getPaymentProviderConfig } from "@/server/integrations/payments";
import { DEFAULT_CONFIGURABLE_PLANS } from "../constants/plans.constants";

export function currentBillingPeriodKey(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function ensureSubscriptionPlansSeeded(): Promise<void> {
  const existingCount = await prisma.subscriptionPlan.count();
  if (existingCount >= DEFAULT_CONFIGURABLE_PLANS.length) {
    return;
  }

  for (const plan of DEFAULT_CONFIGURABLE_PLANS) {
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      update: {},
      create: {
        code: plan.code,
        name: plan.name,
        description: plan.description,
        currency: plan.currency,
        monthlyPrice: new Prisma.Decimal(plan.monthlyPrice),
        annualPrice: new Prisma.Decimal(plan.annualPrice),
        maxTeamMembers: plan.maxTeamMembers,
        maxWhatsappAccounts: plan.maxWhatsappAccounts,
        monthlyMessageLimit: plan.monthlyMessageLimit,
        maxContacts: plan.maxContacts,
        maxActiveCampaigns: plan.maxActiveCampaigns,
        maxActiveWorkflows: plan.maxActiveWorkflows,
        monthlyApiLimit: plan.monthlyApiLimit,
        maxStorageMb: plan.maxStorageMb,
        analyticsLevel: plan.analyticsLevel,
        apiAccess: plan.apiAccess,
        webhookAccess: plan.webhookAccess,
        supportLevel: plan.supportLevel,
        isCustomPricing: plan.isCustomPricing,
        sortOrder: plan.sortOrder,
        features: [...plan.features],
      },
    });
  }
}

export async function listActiveSubscriptionPlans() {
  await ensureSubscriptionPlansSeeded();
  return prisma.subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
  });
}

export async function findPlanByCode(code: SubscriptionPlanTier) {
  await ensureSubscriptionPlansSeeded();
  return prisma.subscriptionPlan.findUnique({ where: { code } });
}

export async function findOrInitializeSubscription(organizationId: string) {
  await ensureSubscriptionPlansSeeded();

  const existing = await prisma.subscription.findUnique({
    where: { organizationId },
    include: {
      plan: true,
      history: {
        orderBy: { createdAt: "desc" },
        take: 25,
      },
    },
  });
  if (existing) {
    return existing;
  }

  const freePlan = await prisma.subscriptionPlan.findUnique({
    where: { code: "FREE" },
  });
  if (!freePlan) {
    throw new Error("Default FREE subscription plan is missing.");
  }

  const now = new Date();
  const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const trialDays = getPaymentProviderConfig().trialDays;
  const trialEndsAt =
    trialDays > 0
      ? new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000)
      : null;

  return prisma.subscription.create({
    data: {
      organizationId,
      planId: freePlan.id,
      billingInterval: BillingInterval.MONTHLY,
      status: trialEndsAt ? SubscriptionStatus.TRIALING : SubscriptionStatus.ACTIVE,
      trialEndsAt,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      history: {
        create: {
          organizationId,
          toPlanCode: freePlan.code,
          toStatus: trialEndsAt
            ? SubscriptionStatus.TRIALING
            : SubscriptionStatus.ACTIVE,
          reason: trialEndsAt
            ? `Initialized ${trialDays}-day evaluation workspace on Free plan.`
            : "Initialized organization on Free plan.",
        },
      },
    },
    include: {
      plan: true,
      history: {
        orderBy: { createdAt: "desc" },
        take: 25,
      },
    },
  });
}

export async function createBillingNotificationForOrg(params: {
  organizationId: string;
  title: string;
  description: string;
  actionUrl?: string;
}) {
  const admins = await prisma.organizationMember.findMany({
    where: {
      organizationId: params.organizationId,
      status: "ACTIVE",
      userRoles: {
        some: {
          role: { name: { in: ["ADMIN", "MANAGER"] } },
        },
      },
    },
    select: { userId: true },
    take: 20,
  });

  if (admins.length === 0) return;

  await prisma.notification.createMany({
    data: admins.map((m) => ({
      organizationId: params.organizationId,
      userId: m.userId,
      category: "SYSTEM",
      title: params.title,
      description: params.description,
      actionUrl: params.actionUrl ?? "/dashboard/billing",
    })),
  });
}

export async function findOrCreateBillingProfile(organizationId: string) {
  const existing = await prisma.billingProfile.findUnique({
    where: { organizationId },
  });
  if (existing) return existing;

  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { name: true, legalName: true, email: true },
  });

  const defaultTax = getPaymentProviderConfig().defaultTaxRatePercent;

  return prisma.billingProfile.create({
    data: {
      organizationId,
      businessName: org?.name ?? "Organization",
      legalName: org?.legalName ?? org?.name ?? "Organization",
      billingEmail: org?.email ?? "billing@example.com",
      billingContact: org?.name ?? "Billing Contact",
      country: "India",
      currency: "INR (₹)",
      taxRatePercent: new Prisma.Decimal(defaultTax),
    },
  });
}

export async function listPaymentTransactionsPaginated(
  organizationId: string,
  page: number,
  pageSize: number
) {
  const [rows, totalCount] = await Promise.all([
    prisma.paymentTransaction.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.paymentTransaction.count({ where: { organizationId } }),
  ]);
  return { rows, totalCount };
}

export async function listInvoicesPaginated(
  organizationId: string,
  page: number,
  pageSize: number
) {
  const [rows, totalCount] = await Promise.all([
    prisma.invoice.findMany({
      where: { organizationId },
      orderBy: { issuedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.invoice.count({ where: { organizationId } }),
  ]);
  return { rows, totalCount };
}

export async function listUsageEventsPaginated(
  organizationId: string,
  params: { periodKey?: string; page: number; pageSize: number }
) {
  const where: Prisma.UsageEventWhereInput = {
    organizationId,
    ...(params.periodKey ? { periodKey: params.periodKey } : {}),
  };

  const [rows, totalCount] = await Promise.all([
    prisma.usageEvent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (params.page - 1) * params.pageSize,
      take: params.pageSize,
    }),
    prisma.usageEvent.count({ where }),
  ]);
  return { rows, totalCount };
}

export async function queryOrganizationLiveUsageSnapshot(
  organizationId: string,
  periodKey: string
) {
  const [
    monthlyCounters,
    contactsCount,
    membersCount,
    pendingInvitesCount,
    whatsappAccountsCount,
    activeCampaignsCount,
    activeWorkflowsCount,
    storageAggregate,
  ] = await Promise.all([
    prisma.monthlyUsageCounter.findMany({
      where: { organizationId, periodKey },
    }),
    prisma.contact.count({
      where: { organizationId, deletedAt: null },
    }),
    prisma.organizationMember.count({
      where: { organizationId, status: "ACTIVE" },
    }),
    prisma.invitation.count({
      where: { organizationId, status: "PENDING" },
    }),
    prisma.whatsAppAccount.count({
      where: { organizationId },
    }),
    prisma.campaign.count({
      where: {
        organizationId,
        status: { in: ["PROCESSING", "QUEUED", "SCHEDULED", "RUNNING"] },
      },
    }),
    prisma.workflow.count({
      where: { organizationId, status: "ACTIVE" },
    }),
    prisma.messageAttachment.aggregate({
      where: { message: { organizationId } },
      _sum: { fileSize: true },
    }),
  ]);

  const counterMap = new Map<UsageMetricType, number>();
  for (const c of monthlyCounters) {
    counterMap.set(c.metric, c.count);
  }

  const totalStorageBytes = Number(storageAggregate._sum.fileSize ?? BigInt(0));

  return {
    outboundMessages: counterMap.get("OUTBOUND_MESSAGES") ?? 0,
    inboundMessages: counterMap.get("INBOUND_MESSAGES") ?? 0,
    apiRequests: counterMap.get("API_REQUESTS") ?? 0,
    contacts: contactsCount,
    teamMembers: membersCount + pendingInvitesCount,
    whatsappAccounts: whatsappAccountsCount,
    activeCampaigns: activeCampaignsCount,
    activeWorkflows: activeWorkflowsCount,
    storageBytes: totalStorageBytes,
  };
}
