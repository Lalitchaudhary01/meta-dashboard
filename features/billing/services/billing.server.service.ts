import { randomUUID } from "node:crypto";
import {
  BillingInterval,
  InvoiceStatus,
  PaymentStatus,
  Prisma,
  SubscriptionPlanTier,
  SubscriptionStatus,
} from "@prisma/client";

import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  resolveSafeSameOriginRedirectUrl,
} from "@/lib/security/url-safety";
import { dispatchConnectFlowEvent } from "@/features/api-webhooks/services/webhook-dispatcher.service";
import {
  getActivePaymentProviderAdapter,
  getPaymentProviderConfig,
  type NormalizedBillingWebhookEvent,
} from "@/server/integrations/payments";
import { PLAN_TIER_RANK } from "../constants/plans.constants";
import {
  createBillingNotificationForOrg,
  currentBillingPeriodKey,
  findOrCreateBillingProfile,
  findOrInitializeSubscription,
  findPlanByCode,
  listActiveSubscriptionPlans,
  listInvoicesPaginated,
  listPaymentTransactionsPaginated,
  listUsageEventsPaginated,
  queryOrganizationLiveUsageSnapshot,
} from "../repositories/billing.repository";
import type {
  BillingInfoFormValues,
  CancelSubscriptionInput,
  ChangePlanInput,
  CreateCheckoutSessionInput,
} from "../schemas/billing.schema";
import type {
  BillingInvoiceDTO,
  BillingProfileDTO,
  CheckoutSessionDTO,
  OrganizationSubscriptionDTO,
  PaymentTransactionDTO,
  SubscriptionPlanDTO,
  UsageQuotaItemDTO,
  UsageSummaryDTO,
} from "../types/billing.types";
import {
  buildVerifiedInvoiceHtmlDocument,
  calculateInvoiceTaxBreakdown,
} from "./invoice.service";
import { evaluateQuotaUtilization } from "./usage-enforcement.service";

function mapPlanToDTO(
  p: Awaited<ReturnType<typeof listActiveSubscriptionPlans>>[number]
): SubscriptionPlanDTO {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description,
    currency: p.currency,
    monthlyPrice: Number(p.monthlyPrice),
    annualPrice: Number(p.annualPrice),
    maxTeamMembers: p.maxTeamMembers,
    maxWhatsappAccounts: p.maxWhatsappAccounts,
    monthlyMessageLimit: p.monthlyMessageLimit,
    maxContacts: p.maxContacts,
    maxActiveCampaigns: p.maxActiveCampaigns,
    maxActiveWorkflows: p.maxActiveWorkflows,
    monthlyApiLimit: p.monthlyApiLimit,
    maxStorageMb: p.maxStorageMb,
    analyticsLevel: p.analyticsLevel,
    apiAccess: p.apiAccess,
    webhookAccess: p.webhookAccess,
    supportLevel: p.supportLevel,
    isCustomPricing: p.isCustomPricing,
    features: Array.isArray(p.features)
      ? (p.features as string[])
      : [],
  };
}

export async function getPlansForSession(): Promise<{
  plans: SubscriptionPlanDTO[];
  providerStatus: {
    configured: boolean;
    provider: string | null;
    error: string | null;
  };
}> {
  const [rows, cfg] = await Promise.all([
    listActiveSubscriptionPlans(),
    Promise.resolve(getPaymentProviderConfig()),
  ]);
  return {
    plans: rows.map(mapPlanToDTO),
    providerStatus: {
      configured: cfg.configured,
      provider: cfg.provider,
      error: cfg.error,
    },
  };
}

export async function getSubscriptionForSession(
  ctx: AuthSessionContext
): Promise<OrganizationSubscriptionDTO> {
  const sub = await findOrInitializeSubscription(ctx.organizationId);
  const cfg = getPaymentProviderConfig();
  const now = Date.now();

  return {
    id: sub.id,
    organizationId: sub.organizationId,
    plan: mapPlanToDTO(sub.plan),
    billingInterval: sub.billingInterval,
    status: sub.status,
    provider: sub.provider,
    paymentMethodSummary: sub.paymentMethodSummary,
    trialEndsAt: sub.trialEndsAt ? sub.trialEndsAt.toISOString() : null,
    currentPeriodStart: sub.currentPeriodStart.toISOString(),
    currentPeriodEnd: sub.currentPeriodEnd.toISOString(),
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    cancelledAt: sub.cancelledAt ? sub.cancelledAt.toISOString() : null,
    gracePeriodEndsAt: sub.gracePeriodEndsAt
      ? sub.gracePeriodEndsAt.toISOString()
      : null,
    isWithinGracePeriod: Boolean(
      sub.status === "PAST_DUE" &&
        sub.gracePeriodEndsAt &&
        sub.gracePeriodEndsAt.getTime() > now
    ),
    history: sub.history.map((h) => ({
      id: h.id,
      fromPlanCode: h.fromPlanCode,
      toPlanCode: h.toPlanCode,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      reason: h.reason,
      createdAt: h.createdAt.toISOString(),
    })),
    paymentProviderStatus: {
      configured: cfg.configured,
      provider: cfg.provider,
      error: cfg.error,
    },
  };
}

export async function createCheckoutSessionForSession(
  ctx: AuthSessionContext,
  input: CreateCheckoutSessionInput
): Promise<CheckoutSessionDTO> {
  const [sub, targetPlan, profile] = await Promise.all([
    findOrInitializeSubscription(ctx.organizationId),
    findPlanByCode(input.planCode),
    findOrCreateBillingProfile(ctx.organizationId),
  ]);

  if (!targetPlan || !targetPlan.isActive) {
    throw new Error("Selected subscription plan is unavailable.");
  }
  if (targetPlan.isCustomPricing) {
    throw new Error(
      "Enterprise plan uses custom procurement. Contact sales or configure custom contract pricing."
    );
  }

  const basePrice =
    input.billingInterval === "ANNUAL"
      ? Number(targetPlan.annualPrice)
      : Number(targetPlan.monthlyPrice);

  if (basePrice <= 0) {
    throw new Error(
      "Selected plan has zero cost; use direct plan switch instead of payment checkout."
    );
  }

  // Strictly require real configured payment provider; never simulate payment success.
  const adapter = getActivePaymentProviderAdapter();
  const taxBreakdown = calculateInvoiceTaxBreakdown({
    subtotal: basePrice,
    taxRatePercent: Number(profile.taxRatePercent),
  });

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  const idempotencyKey = `chk:${ctx.organizationId}:${targetPlan.code}:${input.billingInterval}:${randomUUID()}`;

  const safeSuccessUrl = resolveSafeSameOriginRedirectUrl(
    input.successUrl,
    appUrl,
    "/dashboard/billing?checkout=success"
  );
  const safeCancelUrl = resolveSafeSameOriginRedirectUrl(
    input.cancelUrl,
    appUrl,
    "/dashboard/billing?checkout=cancelled"
  );

  const checkout = await adapter.createCheckoutSession({
    organizationId: ctx.organizationId,
    planCode: targetPlan.code,
    planName: targetPlan.name,
    billingInterval: input.billingInterval,
    currency: targetPlan.currency,
    subtotal: taxBreakdown.subtotal,
    taxAmount: taxBreakdown.taxAmount,
    totalAmount: taxBreakdown.totalAmount,
    customerEmail: profile.billingEmail,
    customerName: profile.legalName ?? profile.businessName,
    idempotencyKey,
    successUrl: safeSuccessUrl,
    cancelUrl: safeCancelUrl,
  });

  const txRow = await prisma.paymentTransaction.create({
    data: {
      organizationId: ctx.organizationId,
      subscriptionId: sub.id,
      planCode: targetPlan.code,
      billingInterval: input.billingInterval,
      provider: checkout.provider,
      providerOrderId: checkout.orderId,
      providerSessionId: checkout.sessionId,
      idempotencyKey,
      amount: new Prisma.Decimal(taxBreakdown.totalAmount),
      subtotal: new Prisma.Decimal(taxBreakdown.subtotal),
      taxAmount: new Prisma.Decimal(taxBreakdown.taxAmount),
      currency: targetPlan.currency,
      status: PaymentStatus.PENDING,
    },
  });

  await recordActivityLog(ctx, {
    module: "Billing & Usage",
    action: "CREATED",
    entityType: "PaymentTransaction",
    entityId: txRow.id,
    affectedResource: `${targetPlan.name} (${input.billingInterval})`,
    description: `Initiated ${checkout.provider} checkout session (${targetPlan.currency} ${taxBreakdown.totalAmount.toFixed(2)})`,
  });

  return {
    configured: true,
    provider: checkout.provider,
    sessionId: checkout.sessionId,
    orderId: checkout.orderId,
    checkoutUrl: checkout.checkoutUrl,
    subtotal: taxBreakdown.subtotal,
    taxAmount: taxBreakdown.taxAmount,
    totalAmount: taxBreakdown.totalAmount,
    currency: targetPlan.currency,
    transactionId: txRow.id,
  };
}

export async function upgradeSubscriptionForSession(
  ctx: AuthSessionContext,
  input: ChangePlanInput
): Promise<{
  requiresCheckout: boolean;
  message: string;
  checkout?: CheckoutSessionDTO;
}> {
  const [sub, targetPlan] = await Promise.all([
    findOrInitializeSubscription(ctx.organizationId),
    findPlanByCode(input.targetPlanCode),
  ]);

  if (!targetPlan) {
    throw new Error("Target subscription plan not found.");
  }

  if (
    PLAN_TIER_RANK[targetPlan.code] < PLAN_TIER_RANK[sub.plan.code]
  ) {
    throw new Error("Use downgrade workflow to move to a lower plan tier.");
  }

  const price =
    input.billingInterval === "ANNUAL"
      ? Number(targetPlan.annualPrice)
      : Number(targetPlan.monthlyPrice);

  if (price > 0) {
    // Upgrades to paid tiers MUST be confirmed via verified checkout + webhook; never activate before payment.
    const checkout = await createCheckoutSessionForSession(ctx, {
      planCode: targetPlan.code,
      billingInterval: input.billingInterval,
    });
    return {
      requiresCheckout: true,
      message:
        "Checkout session created. Subscription activates once provider webhook confirms payment.",
      checkout,
    };
  }

  // Zero-price switch (FREE tier or trial switch)
  await prisma.$transaction([
    prisma.subscription.update({
      where: { id: sub.id },
      data: {
        planId: targetPlan.id,
        billingInterval: input.billingInterval,
        cancelAtPeriodEnd: false,
      },
    }),
    prisma.subscriptionHistory.create({
      data: {
        organizationId: ctx.organizationId,
        subscriptionId: sub.id,
        fromPlanCode: sub.plan.code,
        toPlanCode: targetPlan.code,
        fromStatus: sub.status,
        toStatus: sub.status,
        reason: `Switched billing interval/plan to ${targetPlan.name}`,
        actorId: ctx.userId,
      },
    }),
  ]);

  await createBillingNotificationForOrg({
    organizationId: ctx.organizationId,
    title: `Plan Updated to ${targetPlan.name}`,
    description: `Organization subscription updated to ${targetPlan.name} (${input.billingInterval}).`,
  });

  return {
    requiresCheckout: false,
    message: `Subscription updated to ${targetPlan.name}.`,
  };
}

export async function downgradeSubscriptionForSession(
  ctx: AuthSessionContext,
  input: ChangePlanInput
): Promise<{
  effectiveAt: string;
  targetPlanCode: SubscriptionPlanTier;
  message: string;
}> {
  const [sub, targetPlan, usage] = await Promise.all([
    findOrInitializeSubscription(ctx.organizationId),
    findPlanByCode(input.targetPlanCode),
    queryOrganizationLiveUsageSnapshot(
      ctx.organizationId,
      currentBillingPeriodKey()
    ),
  ]);

  if (!targetPlan) {
    throw new Error("Target subscription plan not found.");
  }

  if (PLAN_TIER_RANK[targetPlan.code] > PLAN_TIER_RANK[sub.plan.code]) {
    throw new Error("Use upgrade flow to move to a higher plan tier.");
  }

  // Validate active resource counts fit or warn clearly before immediate FREE downgrade
  const overages: string[] = [];
  if (usage.teamMembers > targetPlan.maxTeamMembers) {
    overages.push(
      `team members (${usage.teamMembers} > ${targetPlan.maxTeamMembers})`
    );
  }
  if (usage.whatsappAccounts > targetPlan.maxWhatsappAccounts) {
    overages.push(
      `WhatsApp accounts (${usage.whatsappAccounts} > ${targetPlan.maxWhatsappAccounts})`
    );
  }

  if (sub.status === "ACTIVE" && Number(sub.plan.monthlyPrice) > 0) {
    // Schedule downgrade at end of current billing period cleanly
    await prisma.$transaction([
      prisma.subscription.update({
        where: { id: sub.id },
        data: {
          pendingPlanId: targetPlan.id,
          pendingBillingInterval: input.billingInterval,
        },
      }),
      prisma.subscriptionHistory.create({
        data: {
          organizationId: ctx.organizationId,
          subscriptionId: sub.id,
          fromPlanCode: sub.plan.code,
          toPlanCode: targetPlan.code,
          fromStatus: sub.status,
          toStatus: sub.status,
          reason: `Scheduled downgrade to ${targetPlan.name} at period end (${sub.currentPeriodEnd.toISOString().slice(0, 10)})`,
          actorId: ctx.userId,
        },
      }),
    ]);

    await createBillingNotificationForOrg({
      organizationId: ctx.organizationId,
      title: `Plan Downgrade Scheduled (${targetPlan.name})`,
      description: `Your plan will switch to ${targetPlan.name} on ${sub.currentPeriodEnd.toISOString().slice(0, 10)}.`,
    });

    return {
      effectiveAt: sub.currentPeriodEnd.toISOString(),
      targetPlanCode: targetPlan.code,
      message:
        overages.length > 0
          ? `Downgrade scheduled for ${sub.currentPeriodEnd.toISOString().slice(0, 10)}. Reduce ${overages.join(", ")} before renewal.`
          : `Downgrade to ${targetPlan.name} scheduled for end of billing cycle.`,
    };
  }

  if (overages.length > 0) {
    throw new Error(
      `Cannot immediately downgrade to ${targetPlan.name}: current usage exceeds plan limits (${overages.join(", ")}).`
    );
  }

  await prisma.$transaction([
    prisma.subscription.update({
      where: { id: sub.id },
      data: {
        planId: targetPlan.id,
        billingInterval: input.billingInterval,
        pendingPlanId: null,
        pendingBillingInterval: null,
      },
    }),
    prisma.subscriptionHistory.create({
      data: {
        organizationId: ctx.organizationId,
        subscriptionId: sub.id,
        fromPlanCode: sub.plan.code,
        toPlanCode: targetPlan.code,
        fromStatus: sub.status,
        toStatus: sub.status,
        reason: `Downgraded to ${targetPlan.name}`,
        actorId: ctx.userId,
      },
    }),
  ]);

  await recordActivityLog(ctx, {
    module: "Billing & Usage",
    action: "UPDATED",
    entityType: "Subscription",
    entityId: sub.id,
    description: `Downgraded subscription from ${sub.plan.code} to ${targetPlan.code}`,
  });

  return {
    effectiveAt: new Date().toISOString(),
    targetPlanCode: targetPlan.code,
    message: `Downgraded to ${targetPlan.name}.`,
  };
}

export async function cancelSubscriptionForSession(
  ctx: AuthSessionContext,
  input: CancelSubscriptionInput
) {
  const sub = await findOrInitializeSubscription(ctx.organizationId);
  if (sub.status === "CANCELLED" || sub.status === "EXPIRED") {
    throw new Error(`Subscription is already ${sub.status}.`);
  }

  const now = new Date();
  const nextStatus = input.immediate
    ? SubscriptionStatus.CANCELLED
    : sub.status;

  await prisma.$transaction([
    prisma.subscription.update({
      where: { id: sub.id },
      data: {
        cancelAtPeriodEnd: !input.immediate,
        cancelledAt: now,
        status: nextStatus,
      },
    }),
    prisma.subscriptionHistory.create({
      data: {
        organizationId: ctx.organizationId,
        subscriptionId: sub.id,
        fromPlanCode: sub.plan.code,
        toPlanCode: sub.plan.code,
        fromStatus: sub.status,
        toStatus: nextStatus,
        reason: input.immediate
          ? `Immediate cancellation: ${input.reason}`
          : `Scheduled cancellation at period end: ${input.reason}`,
        actorId: ctx.userId,
      },
    }),
  ]);

  await Promise.all([
    createBillingNotificationForOrg({
      organizationId: ctx.organizationId,
      title: "Subscription Cancelled",
      description: input.immediate
        ? `Your ${sub.plan.name} subscription was cancelled immediately.`
        : `Your ${sub.plan.name} subscription will remain active until ${sub.currentPeriodEnd.toISOString().slice(0, 10)} and will not auto-renew.`,
    }),
    recordActivityLog(ctx, {
      module: "Billing & Usage",
      action: "UPDATED",
      entityType: "Subscription",
      entityId: sub.id,
      description: input.immediate
        ? "Cancelled subscription immediately"
        : "Scheduled subscription cancellation at period end",
    }),
  ]);

  return {
    status: nextStatus,
    cancelAtPeriodEnd: !input.immediate,
  };
}

export async function resumeSubscriptionForSession(ctx: AuthSessionContext) {
  const sub = await findOrInitializeSubscription(ctx.organizationId);

  const now = Date.now();
  const isResumableCancelAtPeriodEnd = sub.cancelAtPeriodEnd && sub.status !== "EXPIRED";
  const isResumableCancelledBeforePeriodEnd =
    sub.status === "CANCELLED" && sub.currentPeriodEnd.getTime() > now;

  if (!isResumableCancelAtPeriodEnd && !isResumableCancelledBeforePeriodEnd) {
    throw new Error(
      "Only subscriptions with pending end-of-period cancellation or cancelled before period expiration can be resumed."
    );
  }

  const nextStatus =
    sub.trialEndsAt && sub.trialEndsAt.getTime() > now
      ? SubscriptionStatus.TRIALING
      : SubscriptionStatus.ACTIVE;

  await prisma.$transaction([
    prisma.subscription.update({
      where: { id: sub.id },
      data: {
        cancelAtPeriodEnd: false,
        cancelledAt: null,
        status: nextStatus,
      },
    }),
    prisma.subscriptionHistory.create({
      data: {
        organizationId: ctx.organizationId,
        subscriptionId: sub.id,
        fromPlanCode: sub.plan.code,
        toPlanCode: sub.plan.code,
        fromStatus: sub.status,
        toStatus: nextStatus,
        reason: "Subscription resumed by workspace administrator",
        actorId: ctx.userId,
      },
    }),
  ]);

  await recordActivityLog(ctx, {
    module: "Billing & Usage",
    action: "UPDATED",
    entityType: "Subscription",
    entityId: sub.id,
    description: `Resumed ${sub.plan.code} subscription`,
  });

  return { status: nextStatus, cancelAtPeriodEnd: false };
}

export async function getBillingHistoryForSession(
  ctx: AuthSessionContext,
  page: number,
  pageSize: number
): Promise<{
  items: PaymentTransactionDTO[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}> {
  const { rows, totalCount } = await listPaymentTransactionsPaginated(
    ctx.organizationId,
    page,
    pageSize
  );

  return {
    items: rows.map((r) => ({
      id: r.id,
      provider: r.provider,
      planCode: r.planCode,
      billingInterval: r.billingInterval,
      amount: Number(r.amount),
      subtotal: Number(r.subtotal),
      taxAmount: Number(r.taxAmount),
      currency: r.currency,
      status: r.status,
      paymentMethod: r.paymentMethod,
      providerPaymentId: r.providerPaymentId,
      providerOrderId: r.providerOrderId,
      failureCode: r.failureCode,
      failureReason: r.failureReason,
      refundedAmount: Number(r.refundedAmount),
      paidAt: r.paidAt ? r.paidAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    })),
    page,
    pageSize,
    totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
  };
}

export async function getInvoicesForSession(
  ctx: AuthSessionContext,
  page: number,
  pageSize: number
): Promise<{
  items: BillingInvoiceDTO[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}> {
  const { rows, totalCount } = await listInvoicesPaginated(
    ctx.organizationId,
    page,
    pageSize
  );

  return {
    items: rows.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      billingPeriod: inv.billingPeriod ?? inv.issuedAt.toISOString().slice(0, 7),
      subtotal: Number(inv.subtotal),
      taxRatePercent: Number(inv.taxRatePercent),
      taxAmount: Number(inv.taxAmount),
      taxLabel: inv.taxLabel,
      amount: Number(inv.amount),
      currency: inv.currency,
      status: inv.status,
      legalNameSnapshot: inv.legalNameSnapshot,
      gstinSnapshot: inv.gstinSnapshot,
      stateSnapshot: inv.stateSnapshot,
      pinCodeSnapshot: inv.pinCodeSnapshot,
      transactionRef: inv.transactionRef,
      notes: inv.notes,
      lineItems: Array.isArray(inv.lineItems)
        ? (inv.lineItems as unknown as BillingInvoiceDTO["lineItems"])
        : [],
      issuedAt: inv.issuedAt.toISOString(),
      dueAt: inv.dueAt.toISOString(),
      paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
      canDownload: inv.status === InvoiceStatus.PAID && inv.paidAt !== null,
    })),
    page,
    pageSize,
    totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
  };
}

export async function downloadInvoiceDocumentForSession(
  ctx: AuthSessionContext,
  invoiceId: string
): Promise<{ fileName: string; html: string }> {
  const inv = await prisma.invoice.findFirst({
    where: { id: invoiceId, organizationId: ctx.organizationId },
  });
  if (!inv) {
    throw new Error("Invoice not found in active workspace.");
  }

  const dto: BillingInvoiceDTO = {
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    billingPeriod: inv.billingPeriod ?? inv.issuedAt.toISOString().slice(0, 7),
    subtotal: Number(inv.subtotal),
    taxRatePercent: Number(inv.taxRatePercent),
    taxAmount: Number(inv.taxAmount),
    taxLabel: inv.taxLabel,
    amount: Number(inv.amount),
    currency: inv.currency,
    status: inv.status,
    legalNameSnapshot: inv.legalNameSnapshot,
    gstinSnapshot: inv.gstinSnapshot,
    stateSnapshot: inv.stateSnapshot,
    pinCodeSnapshot: inv.pinCodeSnapshot,
    transactionRef: inv.transactionRef,
    notes: inv.notes,
    lineItems: Array.isArray(inv.lineItems)
      ? (inv.lineItems as unknown as BillingInvoiceDTO["lineItems"])
      : [],
    issuedAt: inv.issuedAt.toISOString(),
    dueAt: inv.dueAt.toISOString(),
    paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
    canDownload: inv.status === InvoiceStatus.PAID && inv.paidAt !== null,
  };

  return {
    fileName: `${inv.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, "_")}.html`,
    html: buildVerifiedInvoiceHtmlDocument(dto),
  };
}

export async function getBillingProfileForSession(
  ctx: AuthSessionContext
): Promise<BillingProfileDTO> {
  const bp = await findOrCreateBillingProfile(ctx.organizationId);
  return {
    businessName: bp.businessName,
    legalName: bp.legalName ?? bp.businessName,
    gstin: bp.gstin ?? "",
    billingContact: bp.billingContact ?? "",
    billingEmail: bp.billingEmail,
    billingAddress: bp.address ?? "",
    city: bp.city ?? "",
    state: bp.state ?? "",
    country: bp.country,
    postalCode: bp.postalCode ?? "",
    pinCode: bp.pinCode ?? "",
    currency: bp.currency,
    taxRatePercent: Number(bp.taxRatePercent),
  };
}

export async function updateBillingProfileForSession(
  ctx: AuthSessionContext,
  input: BillingInfoFormValues
): Promise<BillingProfileDTO> {
  const updated = await prisma.billingProfile.upsert({
    where: { organizationId: ctx.organizationId },
    update: {
      billingContact: input.billingContact,
      billingEmail: input.billingEmail,
      businessName: input.businessName,
      legalName: input.legalName || input.businessName,
      gstin: input.gstin || null,
      address: input.billingAddress,
      city: input.city || null,
      state: input.state || null,
      country: input.country,
      postalCode: input.postalCode || null,
      pinCode: input.pinCode || null,
      currency: input.currency,
      taxRatePercent: new Prisma.Decimal(input.taxRatePercent ?? 18),
    },
    create: {
      organizationId: ctx.organizationId,
      billingContact: input.billingContact,
      billingEmail: input.billingEmail,
      businessName: input.businessName,
      legalName: input.legalName || input.businessName,
      gstin: input.gstin || null,
      address: input.billingAddress,
      city: input.city || null,
      state: input.state || null,
      country: input.country,
      postalCode: input.postalCode || null,
      pinCode: input.pinCode || null,
      currency: input.currency,
      taxRatePercent: new Prisma.Decimal(input.taxRatePercent ?? 18),
    },
  });

  await recordActivityLog(ctx, {
    module: "Billing & Usage",
    category: "Settings",
    action: "UPDATED",
    entityType: "BillingProfile",
    description: `Updated billing & GST profile (${input.billingEmail})`,
  });

  return {
    businessName: updated.businessName,
    legalName: updated.legalName ?? updated.businessName,
    gstin: updated.gstin ?? "",
    billingContact: updated.billingContact ?? "",
    billingEmail: updated.billingEmail,
    billingAddress: updated.address ?? "",
    city: updated.city ?? "",
    state: updated.state ?? "",
    country: updated.country,
    postalCode: updated.postalCode ?? "",
    pinCode: updated.pinCode ?? "",
    currency: updated.currency,
    taxRatePercent: Number(updated.taxRatePercent),
  };
}

export async function getUsageSummaryForSession(
  ctx: AuthSessionContext
): Promise<UsageSummaryDTO> {
  const periodKey = currentBillingPeriodKey();
  const [sub, snap] = await Promise.all([
    findOrInitializeSubscription(ctx.organizationId),
    queryOrganizationLiveUsageSnapshot(ctx.organizationId, periodKey),
  ]);

  const makeItem = (
    metric: UsageQuotaItemDTO["metric"],
    label: string,
    used: number,
    limit: number | null,
    unit: string
  ): UsageQuotaItemDTO => {
    const evalRes = evaluateQuotaUtilization({ used, limit });
    return {
      metric,
      label,
      used,
      limit,
      remaining: evalRes.remaining,
      percentUsed: evalRes.percentUsed,
      warningTriggered: evalRes.warningReached,
      exceeded: evalRes.limitReached,
      unit,
    };
  };

  const storageUsedMb = Math.round((snap.storageBytes / (1024 * 1024)) * 10) / 10;

  return {
    periodKey,
    planCode: sub.plan.code,
    planName: sub.plan.name,
    subscriptionStatus: sub.status,
    quotas: [
      makeItem(
        "OUTBOUND_MESSAGES",
        "Outbound WhatsApp Messages (Monthly)",
        snap.outboundMessages,
        sub.plan.monthlyMessageLimit,
        "messages"
      ),
      makeItem(
        "INBOUND_MESSAGES",
        "Inbound WhatsApp Messages (Monthly)",
        snap.inboundMessages,
        null,
        "messages"
      ),
      makeItem(
        "CONTACTS",
        "CRM Contacts",
        snap.contacts,
        sub.plan.maxContacts,
        "contacts"
      ),
      makeItem(
        "TEAM_MEMBERS",
        "Team Members & Invites",
        snap.teamMembers,
        sub.plan.maxTeamMembers,
        "seats"
      ),
      makeItem(
        "WHATSAPP_ACCOUNTS",
        "WhatsApp Business Accounts",
        snap.whatsappAccounts,
        sub.plan.maxWhatsappAccounts,
        "accounts"
      ),
      makeItem(
        "CAMPAIGNS",
        "Active Campaigns",
        snap.activeCampaigns,
        sub.plan.maxActiveCampaigns,
        "campaigns"
      ),
      makeItem(
        "WORKFLOWS",
        "Active Automations",
        snap.activeWorkflows,
        sub.plan.maxActiveWorkflows,
        "workflows"
      ),
      makeItem(
        "API_REQUESTS",
        "API Requests (Monthly)",
        snap.apiRequests,
        sub.plan.apiAccess ? sub.plan.monthlyApiLimit : 0,
        "requests"
      ),
    ],
    storageUsedMb,
    storageLimitMb: sub.plan.maxStorageMb,
    outboundMessagesThisMonth: snap.outboundMessages,
    inboundMessagesThisMonth: snap.inboundMessages,
    apiRequestsThisMonth: snap.apiRequests,
  };
}

export async function getUsageHistoryForSession(
  ctx: AuthSessionContext,
  params: { periodKey?: string; page: number; pageSize: number }
) {
  const { rows, totalCount } = await listUsageEventsPaginated(
    ctx.organizationId,
    params
  );

  return {
    items: rows.map((r) => ({
      id: r.id,
      date: r.createdAt.toISOString(),
      metric: r.metric,
      quantity: r.quantity,
      periodKey: r.periodKey,
    })),
    page: params.page,
    pageSize: params.pageSize,
    totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / params.pageSize)),
  };
}

export async function getUsageLimitsForSession(ctx: AuthSessionContext) {
  const [sub, alerts] = await Promise.all([
    findOrInitializeSubscription(ctx.organizationId),
    prisma.usageAlert.findUnique({
      where: {
        organizationId_alertType: {
          organizationId: ctx.organizationId,
          alertType: "MONTHLY_MESSAGES",
        },
      },
    }),
  ]);

  return {
    plan: mapPlanToDTO(sub.plan),
    alerts: {
      monthlyMessageThreshold:
        alerts?.threshold ?? sub.plan.monthlyMessageLimit,
      warningPercent: alerts?.warningPercent ?? 80,
      emailAlerts: alerts?.emailAlerts ?? true,
      inAppAlerts: alerts?.inAppAlerts ?? true,
    },
  };
}

/**
 * Applies verified billing provider webhook events atomically and idempotently.
 */
export async function applyVerifiedBillingWebhookEvent(
  event: NormalizedBillingWebhookEvent,
  webhookEventId?: string
): Promise<{ applied: boolean; action: string }> {
  const now = new Date();
  const txRecord = await prisma.paymentTransaction.findFirst({
    where: {
      OR: [
        ...(event.providerOrderId
          ? [{ providerOrderId: event.providerOrderId }]
          : []),
        ...(event.providerSessionId
          ? [{ providerSessionId: event.providerSessionId }]
          : []),
        ...(event.providerPaymentId
          ? [{ providerPaymentId: event.providerPaymentId }]
          : []),
      ],
    },
  });

  const subByProvider = event.providerSubscriptionId
    ? await prisma.subscription.findUnique({
        where: { providerSubscriptionId: event.providerSubscriptionId },
        include: { plan: true },
      })
    : null;

  const orgId =
    txRecord?.organizationId ??
    subByProvider?.organizationId ??
    event.organizationId;

  if (!orgId) {
    return { applied: false, action: "UNRESOLVED_ORGANIZATION" };
  }

  const sub =
    subByProvider ?? (await findOrInitializeSubscription(orgId));
  const profile = await findOrCreateBillingProfile(orgId);

  if (
    event.eventType === "PAYMENT_CAPTURED" ||
    event.eventType === "SUBSCRIPTION_ACTIVATED" ||
    event.eventType === "SUBSCRIPTION_RENEWED"
  ) {
    const targetCode: SubscriptionPlanTier =
      event.planCode ?? txRecord?.planCode ?? sub.plan.code;
    const targetInterval: BillingInterval =
      event.billingInterval ?? txRecord?.billingInterval ?? sub.billingInterval;
    const targetPlan =
      (await findPlanByCode(targetCode)) ?? sub.plan;

    const periodDays = targetInterval === "ANNUAL" ? 365 : 30;
    const periodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);

    const amountTotal =
      event.amount ?? Number(txRecord?.amount ?? targetPlan.monthlyPrice);
    const subtotalVal = Number(txRecord?.subtotal ?? amountTotal);
    const taxVal = Number(txRecord?.taxAmount ?? 0);
    const taxRate = Number(profile.taxRatePercent);
    const invoiceNum = `CF-${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}-${randomUUID().slice(0, 6).toUpperCase()}`;

    await prisma.$transaction(async (tx) => {
      let paymentId = txRecord?.id;
      if (txRecord) {
        if (txRecord.status !== PaymentStatus.CAPTURED) {
          await tx.paymentTransaction.update({
            where: { id: txRecord.id },
            data: {
              status: PaymentStatus.CAPTURED,
              providerPaymentId:
                event.providerPaymentId ?? txRecord.providerPaymentId,
              paymentMethod: event.paymentMethod ?? txRecord.paymentMethod,
              paidAt: now,
            },
          });
        }
      } else {
        const createdTx = await tx.paymentTransaction.create({
          data: {
            organizationId: orgId,
            subscriptionId: sub.id,
            planCode: targetPlan.code,
            billingInterval: targetInterval,
            provider: event.provider,
            providerOrderId: event.providerOrderId,
            providerPaymentId: event.providerPaymentId,
            providerSessionId: event.providerSessionId,
            idempotencyKey: `wh:${event.externalEventId}`,
            amount: new Prisma.Decimal(amountTotal),
            subtotal: new Prisma.Decimal(subtotalVal),
            taxAmount: new Prisma.Decimal(taxVal),
            currency: event.currency ?? targetPlan.currency,
            status: PaymentStatus.CAPTURED,
            paymentMethod: event.paymentMethod,
            paidAt: now,
          },
        });
        paymentId = createdTx.id;
      }

      await tx.subscription.update({
        where: { id: sub.id },
        data: {
          planId: targetPlan.id,
          billingInterval: targetInterval,
          status: SubscriptionStatus.ACTIVE,
          provider: event.provider,
          providerSubscriptionId:
            event.providerSubscriptionId ?? sub.providerSubscriptionId,
          providerCustomerId:
            event.providerCustomerId ?? sub.providerCustomerId,
          paymentMethodSummary: event.paymentMethod ?? sub.paymentMethodSummary,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: false,
          cancelledAt: null,
          gracePeriodEndsAt: null,
          pendingPlanId: null,
          pendingBillingInterval: null,
        },
      });

      await tx.subscriptionHistory.create({
        data: {
          organizationId: orgId,
          subscriptionId: sub.id,
          fromPlanCode: sub.plan.code,
          toPlanCode: targetPlan.code,
          fromStatus: sub.status,
          toStatus: SubscriptionStatus.ACTIVE,
          reason: `Confirmed payment via ${event.provider} (${event.eventType})`,
        },
      });

      // Only issue PAID invoice for confirmed payment
      await tx.invoice.create({
        data: {
          organizationId: orgId,
          subscriptionId: sub.id,
          paymentId,
          invoiceNumber: invoiceNum,
          billingPeriod: `${now.toISOString().slice(0, 10)} → ${periodEnd.toISOString().slice(0, 10)}`,
          subtotal: new Prisma.Decimal(subtotalVal),
          taxAmount: new Prisma.Decimal(taxVal),
          taxRatePercent: new Prisma.Decimal(taxRate),
          taxLabel: profile.country === "India" ? "GST" : "Tax",
          amount: new Prisma.Decimal(amountTotal),
          currency: event.currency ?? targetPlan.currency,
          status: InvoiceStatus.PAID,
          legalNameSnapshot: profile.legalName ?? profile.businessName,
          gstinSnapshot: profile.gstin,
          stateSnapshot: profile.state,
          pinCodeSnapshot: profile.pinCode,
          transactionRef:
            event.providerPaymentId ?? event.providerOrderId ?? event.externalEventId,
          lineItems: [
            {
              description: `ConnectFlow ${targetPlan.name} Plan (${targetInterval})`,
              quantity: "1",
              amount: subtotalVal,
            },
          ],
          issuedAt: now,
          dueAt: now,
          paidAt: now,
        },
      });

      if (webhookEventId) {
        await tx.webhookEvent.updateMany({
          where: { id: webhookEventId },
          data: { processedAt: now },
        });
      }
    });

    await createBillingNotificationForOrg({
      organizationId: orgId,
      title: `Payment Successful · ${targetPlan.name}`,
      description: `Confirmed ${event.currency ?? targetPlan.currency} ${amountTotal.toFixed(2)} via ${event.provider}. Subscription is now ACTIVE.`,
    });

    void dispatchConnectFlowEvent({
      organizationId: orgId,
      eventType: "payment.succeeded",
      externalEventId: `pay:${event.externalEventId}:succeeded`,
      data: {
        provider: event.provider,
        planCode: targetPlan.code,
        amount: amountTotal,
        currency: event.currency ?? targetPlan.currency,
      },
    }).catch(() => {});

    void dispatchConnectFlowEvent({
      organizationId: orgId,
      eventType: "subscription.updated",
      externalEventId: `sub:${sub.id}:${event.externalEventId}`,
      data: {
        subscriptionId: sub.id,
        planCode: targetPlan.code,
        status: "ACTIVE",
        billingInterval: targetInterval,
      },
    }).catch(() => {});

    return { applied: true, action: event.eventType };
  }

  if (
    event.eventType === "PAYMENT_FAILED" ||
    event.eventType === "SUBSCRIPTION_PAST_DUE"
  ) {
    const graceDays = getPaymentProviderConfig().graceDays;
    const graceEnd = new Date(
      now.getTime() + graceDays * 24 * 60 * 60 * 1000
    );

    await prisma.$transaction(async (tx) => {
      if (txRecord) {
        await tx.paymentTransaction.update({
          where: { id: txRecord.id },
          data: {
            status: PaymentStatus.FAILED,
            failureCode: event.failureCode,
            failureReason: event.failureReason ?? "Payment attempt declined.",
          },
        });
      }

      await tx.subscription.update({
        where: { id: sub.id },
        data: {
          status: SubscriptionStatus.PAST_DUE,
          gracePeriodEndsAt: graceEnd,
        },
      });

      await tx.subscriptionHistory.create({
        data: {
          organizationId: orgId,
          subscriptionId: sub.id,
          fromPlanCode: sub.plan.code,
          toPlanCode: sub.plan.code,
          fromStatus: sub.status,
          toStatus: SubscriptionStatus.PAST_DUE,
          reason: event.failureReason ?? "Payment failed; grace period started.",
        },
      });

      if (webhookEventId) {
        await tx.webhookEvent.updateMany({
          where: { id: webhookEventId },
          data: { processedAt: now },
        });
      }
    });

    await createBillingNotificationForOrg({
      organizationId: orgId,
      title: "Payment Failed · Action Required",
      description: `Renewal payment failed (${event.failureReason ?? "provider error"}). Grace period ends ${graceEnd.toISOString().slice(0, 10)}.`,
    });

    void dispatchConnectFlowEvent({
      organizationId: orgId,
      eventType: "payment.failed",
      externalEventId: `pay:${event.externalEventId}:failed`,
      data: {
        provider: event.provider,
        failureCode: event.failureCode ?? null,
        failureReason: event.failureReason ?? "Payment attempt declined.",
        gracePeriodEndsAt: graceEnd.toISOString(),
      },
    }).catch(() => {});

    void dispatchConnectFlowEvent({
      organizationId: orgId,
      eventType: "subscription.updated",
      externalEventId: `sub:${sub.id}:past_due:${event.externalEventId}`,
      data: {
        subscriptionId: sub.id,
        planCode: sub.plan.code,
        status: "PAST_DUE",
      },
    }).catch(() => {});

    return { applied: true, action: event.eventType };
  }

  if (event.eventType === "PAYMENT_REFUNDED") {
    await prisma.$transaction(async (tx) => {
      if (txRecord) {
        await tx.paymentTransaction.update({
          where: { id: txRecord.id },
          data: {
            status: PaymentStatus.REFUNDED,
            refundedAmount: new Prisma.Decimal(
              event.refundAmount ?? Number(txRecord.amount)
            ),
            refundedAt: now,
          },
        });
        await tx.invoice.updateMany({
          where: { paymentId: txRecord.id },
          data: { status: InvoiceStatus.REFUNDED },
        });
      }
      if (webhookEventId) {
        await tx.webhookEvent.updateMany({
          where: { id: webhookEventId },
          data: { processedAt: now },
        });
      }
    });
    return { applied: true, action: "PAYMENT_REFUNDED" };
  }

  if (
    event.eventType === "SUBSCRIPTION_CANCELLED" ||
    event.eventType === "SUBSCRIPTION_PAUSED"
  ) {
    const nextStatus =
      event.eventType === "SUBSCRIPTION_PAUSED"
        ? SubscriptionStatus.PAUSED
        : SubscriptionStatus.CANCELLED;

    await prisma.$transaction([
      prisma.subscription.update({
        where: { id: sub.id },
        data: {
          status: nextStatus,
          cancelledAt:
            nextStatus === SubscriptionStatus.CANCELLED ? now : sub.cancelledAt,
        },
      }),
      prisma.subscriptionHistory.create({
        data: {
          organizationId: orgId,
          subscriptionId: sub.id,
          fromPlanCode: sub.plan.code,
          toPlanCode: sub.plan.code,
          fromStatus: sub.status,
          toStatus: nextStatus,
          reason: `Synced from ${event.provider} webhook (${event.eventType})`,
        },
      }),
    ]);

    void dispatchConnectFlowEvent({
      organizationId: orgId,
      eventType: "subscription.updated",
      externalEventId: `sub:${sub.id}:${nextStatus}:${event.externalEventId}`,
      data: {
        subscriptionId: sub.id,
        planCode: sub.plan.code,
        status: nextStatus,
      },
    }).catch(() => {});

    return { applied: true, action: event.eventType };
  }

  return { applied: false, action: "UNHANDLED" };
}
