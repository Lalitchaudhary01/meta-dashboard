import { NextRequest, NextResponse } from "next/server";

import { logStructured } from "@/lib/observability/logger";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { checkRateLimitDistributed } from "@/server/middleware/rate-limit";
import { recordAndCheckDuplicateWebhookEvent } from "@/server/queue/processors";
import {
  getActivePaymentProviderAdapter,
  getPaymentProviderConfig,
} from "@/server/integrations/payments";
import { applyVerifiedBillingWebhookEvent } from "@/features/billing/services/billing.server.service";

const MAX_BILLING_WEBHOOK_BODY_BYTES = 512 * 1024; // 512 KB cap

export async function GET() {
  const cfg = getPaymentProviderConfig();
  return NextResponse.json({
    configured: cfg.configured,
    provider: cfg.provider,
    message: cfg.configured
      ? "Payment webhook endpoint ready."
      : "Payment provider webhook is not configured.",
  });
}

export async function POST(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const rate = await checkRateLimitDistributed(`webhook:billing:${ip}`, 180, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_BILLING_WEBHOOK_BODY_BYTES
  ) {
    return NextResponse.json(
      { error: "Webhook payload too large" },
      { status: 413 }
    );
  }

  const cfg = getPaymentProviderConfig();
  if (!cfg.configured || !cfg.provider) {
    return NextResponse.json(
      { error: "Payment provider is not configured.", code: "NOT_CONFIGURED" },
      { status: 503 }
    );
  }

  // Always read exact raw body bytes BEFORE JSON parsing to verify HMAC signature cleanly
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_BILLING_WEBHOOK_BODY_BYTES) {
    return NextResponse.json(
      { error: "Webhook payload too large" },
      { status: 413 }
    );
  }
  const adapter = getActivePaymentProviderAdapter();
  const signatureHeader =
    cfg.provider === "stripe"
      ? request.headers.get("stripe-signature")
      : request.headers.get("x-razorpay-signature");

  if (!adapter.verifyWebhookSignature(rawBody, signatureHeader)) {
    logStructured("warn", "payment.webhook_invalid_signature", {
      ip,
      provider: cfg.provider,
    });
    return NextResponse.json(
      { error: "Invalid payment webhook signature" },
      { status: 401 }
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 503 }
    );
  }

  let normalized;
  try {
    normalized = adapter.normalizeWebhookEvent(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Malformed payment webhook payload" },
      { status: 400 }
    );
  }

  // Resolve target organization safely from transaction/subscription/metadata before deduplication
  let organizationId = normalized.organizationId;
  if (!organizationId && (normalized.providerOrderId || normalized.providerSessionId || normalized.providerPaymentId)) {
    const matchedTx = await prisma.paymentTransaction.findFirst({
      where: {
        OR: [
          ...(normalized.providerOrderId
            ? [{ providerOrderId: normalized.providerOrderId }]
            : []),
          ...(normalized.providerSessionId
            ? [{ providerSessionId: normalized.providerSessionId }]
            : []),
          ...(normalized.providerPaymentId
            ? [{ providerPaymentId: normalized.providerPaymentId }]
            : []),
        ],
      },
      select: { organizationId: true },
    });
    organizationId = matchedTx?.organizationId;
  }
  if (!organizationId && normalized.providerSubscriptionId) {
    const matchedSub = await prisma.subscription.findUnique({
      where: { providerSubscriptionId: normalized.providerSubscriptionId },
      select: { organizationId: true },
    });
    organizationId = matchedSub?.organizationId;
  }

  if (!organizationId) {
    return NextResponse.json(
      { received: true, applied: false, reason: "NO_MATCHING_ORGANIZATION" },
      { status: 202 }
    );
  }

  const dedup = await recordAndCheckDuplicateWebhookEvent({
    organizationId,
    source: `billing_${cfg.provider}`,
    externalEventId: normalized.externalEventId,
    eventType: normalized.eventType,
    payload: normalized.rawPayload,
  });

  if (dedup.duplicate) {
    return NextResponse.json({ received: true, duplicate: true }, { status: 200 });
  }

  const result = await applyVerifiedBillingWebhookEvent(
    normalized,
    dedup.eventId
  );

  return NextResponse.json(
    {
      received: true,
      applied: result.applied,
      action: result.action,
    },
    { status: 200 }
  );
}
