import { createHmac, timingSafeEqual } from "node:crypto";
import type {
  BillingInterval,
  SubscriptionPlanTier,
} from "@prisma/client";

import {
  getPaymentProviderConfig,
  PaymentProviderNotConfiguredError,
} from "./payment-provider.config";
import type {
  CheckoutSessionResult,
  CreateCheckoutParams,
  NormalizedBillingWebhookEvent,
  PaymentProviderAdapter,
  SupportedPaymentProvider,
  VerifiedPaymentResult,
  VerifyPaymentParams,
} from "./payment-provider.types";

function safeCompareHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a.trim().toLowerCase(), "utf8");
  const bufB = Buffer.from(b.trim().toLowerCase(), "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Razorpay HMAC-SHA256 webhook signature (x-razorpay-signature).
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const expected = createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");
  return safeCompareHex(expected, signatureHeader);
}

/**
 * Verifies Stripe webhook signature header (`t=<unix>,v1=<hex_sig>`) with replay window tolerance.
 */
export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  options?: { nowSeconds?: number; toleranceSeconds?: number }
): boolean {
  if (!signatureHeader || !webhookSecret) return false;

  const parts = signatureHeader.split(",").map((p) => p.trim());
  const tsPart = parts.find((p) => p.startsWith("t="))?.slice(2);
  const sigs = parts
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3));

  if (!tsPart || sigs.length === 0) return false;
  const timestamp = Number(tsPart);
  if (!Number.isFinite(timestamp)) return false;

  const nowSec = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = options?.toleranceSeconds ?? 300;
  if (Math.abs(nowSec - timestamp) > tolerance) {
    return false;
  }

  const signedPayload = `${tsPart}.${rawBody}`;
  const expected = createHmac("sha256", webhookSecret)
    .update(signedPayload)
    .digest("hex");

  return sigs.some((sig) => safeCompareHex(expected, sig));
}

export function verifyWebhookSignatureForProvider(params: {
  provider: SupportedPaymentProvider;
  rawBody: string;
  signatureHeader: string | null;
  webhookSecret: string;
  nowSeconds?: number;
}): boolean {
  if (params.provider === "razorpay") {
    return verifyRazorpayWebhookSignature(
      params.rawBody,
      params.signatureHeader,
      params.webhookSecret
    );
  }
  return verifyStripeWebhookSignature(
    params.rawBody,
    params.signatureHeader,
    params.webhookSecret,
    { nowSeconds: params.nowSeconds }
  );
}

function asTier(val: unknown): SubscriptionPlanTier | undefined {
  if (typeof val !== "string") return undefined;
  const upper = val.toUpperCase();
  if (
    upper === "FREE" ||
    upper === "STARTER" ||
    upper === "GROWTH" ||
    upper === "BUSINESS" ||
    upper === "ENTERPRISE"
  ) {
    return upper;
  }
  return undefined;
}

function asInterval(val: unknown): BillingInterval | undefined {
  if (typeof val !== "string") return undefined;
  const upper = val.toUpperCase();
  if (upper === "MONTHLY" || upper === "ANNUAL") return upper;
  return undefined;
}

export function normalizePaymentWebhookPayload(
  provider: SupportedPaymentProvider,
  rawBody: string
): NormalizedBillingWebhookEvent {
  const payload = JSON.parse(rawBody) as Record<string, unknown>;

  if (provider === "razorpay") {
    const event = String(payload.event ?? "unhandled");
    const entityWrap = (payload.payload ?? {}) as Record<
      string,
      { entity?: Record<string, unknown> }
    >;
    const payEntity = entityWrap.payment?.entity;
    const subEntity = entityWrap.subscription?.entity;
    const refundEntity = entityWrap.refund?.entity;
    const notes = ((payEntity?.notes ??
      subEntity?.notes ??
      {}) as Record<string, unknown>);

    let eventType: NormalizedBillingWebhookEvent["eventType"] = "UNHANDLED";
    if (event === "payment.captured") eventType = "PAYMENT_CAPTURED";
    else if (event === "payment.failed") eventType = "PAYMENT_FAILED";
    else if (event === "refund.processed") eventType = "PAYMENT_REFUNDED";
    else if (event === "subscription.activated") eventType = "SUBSCRIPTION_ACTIVATED";
    else if (event === "subscription.charged") eventType = "SUBSCRIPTION_RENEWED";
    else if (event === "subscription.pending" || event === "subscription.halted")
      eventType = "SUBSCRIPTION_PAST_DUE";
    else if (event === "subscription.cancelled") eventType = "SUBSCRIPTION_CANCELLED";
    else if (event === "subscription.paused") eventType = "SUBSCRIPTION_PAUSED";

    const rawAmountMinor = Number(
      payEntity?.amount ?? refundEntity?.amount ?? 0
    );

    return {
      externalEventId:
        String(
          (payload as { account_id?: string }).account_id ?? "rzp"
        ) +
        ":" +
        event +
        ":" +
        String(
          payEntity?.id ?? subEntity?.id ?? refundEntity?.id ?? payload.created_at
        ),
      provider,
      eventType,
      organizationId:
        typeof notes.organizationId === "string"
          ? notes.organizationId
          : undefined,
      planCode: asTier(notes.planCode),
      billingInterval: asInterval(notes.billingInterval),
      providerSubscriptionId:
        typeof subEntity?.id === "string" ? subEntity.id : undefined,
      providerOrderId:
        typeof payEntity?.order_id === "string" ? payEntity.order_id : undefined,
      providerPaymentId:
        typeof payEntity?.id === "string" ? payEntity.id : undefined,
      amount: rawAmountMinor > 0 ? rawAmountMinor / 100 : undefined,
      currency:
        typeof payEntity?.currency === "string"
          ? payEntity.currency.toUpperCase()
          : undefined,
      paymentMethod:
        typeof payEntity?.method === "string" ? payEntity.method : undefined,
      failureCode:
        typeof payEntity?.error_code === "string"
          ? payEntity.error_code
          : undefined,
      failureReason:
        typeof payEntity?.error_description === "string"
          ? payEntity.error_description
          : undefined,
      refundAmount:
        typeof refundEntity?.amount === "number"
          ? refundEntity.amount / 100
          : undefined,
      rawPayload: payload,
    };
  }

  // Stripe event normalization
  const eventTypeRaw = String(payload.type ?? "unhandled");
  const dataObj = ((payload.data as { object?: Record<string, unknown> })?.object ??
    {}) as Record<string, unknown>;
  const metadata = ((dataObj.metadata ?? {}) as Record<string, unknown>);

  let eventType: NormalizedBillingWebhookEvent["eventType"] = "UNHANDLED";
  if (
    eventTypeRaw === "checkout.session.completed" ||
    eventTypeRaw === "invoice.payment_succeeded"
  ) {
    eventType = "PAYMENT_CAPTURED";
  } else if (
    eventTypeRaw === "invoice.payment_failed" ||
    eventTypeRaw === "payment_intent.payment_failed"
  ) {
    eventType = "PAYMENT_FAILED";
  } else if (eventTypeRaw === "charge.refunded") {
    eventType = "PAYMENT_REFUNDED";
  } else if (eventTypeRaw === "customer.subscription.deleted") {
    eventType = "SUBSCRIPTION_CANCELLED";
  } else if (eventTypeRaw === "customer.subscription.paused") {
    eventType = "SUBSCRIPTION_PAUSED";
  } else if (eventTypeRaw === "customer.subscription.updated") {
    const subStatus = String(dataObj.status ?? "").toLowerCase();
    if (subStatus === "past_due") eventType = "SUBSCRIPTION_PAST_DUE";
    else if (subStatus === "active") eventType = "SUBSCRIPTION_RENEWED";
    else if (subStatus === "canceled") eventType = "SUBSCRIPTION_CANCELLED";
  }

  const amountMinor = Number(
    dataObj.amount_total ?? dataObj.amount_paid ?? dataObj.amount ?? 0
  );

  return {
    externalEventId: String(payload.id ?? `stripe:${eventTypeRaw}:${Date.now()}`),
    provider,
    eventType,
    organizationId:
      typeof metadata.organizationId === "string"
        ? metadata.organizationId
        : undefined,
    planCode: asTier(metadata.planCode),
    billingInterval: asInterval(metadata.billingInterval),
    providerSubscriptionId:
      typeof dataObj.subscription === "string"
        ? dataObj.subscription
        : eventTypeRaw.startsWith("customer.subscription") &&
            typeof dataObj.id === "string"
          ? dataObj.id
          : undefined,
    providerCustomerId:
      typeof dataObj.customer === "string" ? dataObj.customer : undefined,
    providerSessionId:
      eventTypeRaw.startsWith("checkout.session") &&
      typeof dataObj.id === "string"
        ? dataObj.id
        : undefined,
    providerPaymentId:
      typeof dataObj.payment_intent === "string"
        ? dataObj.payment_intent
        : undefined,
    amount: amountMinor > 0 ? amountMinor / 100 : undefined,
    currency:
      typeof dataObj.currency === "string"
        ? dataObj.currency.toUpperCase()
        : undefined,
    failureReason:
      typeof (dataObj.last_payment_error as { message?: string } | undefined)
        ?.message === "string"
        ? (dataObj.last_payment_error as { message: string }).message
        : undefined,
    refundAmount:
      typeof dataObj.amount_refunded === "number"
        ? dataObj.amount_refunded / 100
        : undefined,
    rawPayload: payload,
  };
}

class StripePaymentProvider implements PaymentProviderAdapter {
  readonly provider = "stripe" as const;

  constructor(
    private readonly secretKey: string,
    private readonly webhookSecret: string
  ) {}

  async createCheckoutSession(
    params: CreateCheckoutParams
  ): Promise<CheckoutSessionResult> {
    const form = new URLSearchParams();
    form.set("mode", "payment");
    form.set("success_url", params.successUrl);
    form.set("cancel_url", params.cancelUrl);
    form.set("customer_email", params.customerEmail);
    form.set("line_items[0][quantity]", "1");
    form.set("line_items[0][price_data][currency]", params.currency.toLowerCase());
    form.set(
      "line_items[0][price_data][unit_amount]",
      String(Math.round(params.totalAmount * 100))
    );
    form.set(
      "line_items[0][price_data][product_data][name]",
      `ConnectFlow ${params.planName} (${params.billingInterval})`
    );
    form.set("metadata[organizationId]", params.organizationId);
    form.set("metadata[planCode]", params.planCode);
    form.set("metadata[billingInterval]", params.billingInterval);

    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": params.idempotencyKey,
      },
      body: form.toString(),
    });

    const json = (await res.json()) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };
    if (!res.ok || !json.id) {
      throw new Error(
        json.error?.message ?? "Stripe checkout session creation failed."
      );
    }

    return {
      provider: "stripe",
      sessionId: json.id,
      orderId: null,
      checkoutUrl: json.url ?? null,
      amount: params.totalAmount,
      currency: params.currency,
    };
  }

  async verifyPayment(
    params: VerifyPaymentParams
  ): Promise<VerifiedPaymentResult> {
    if (!params.sessionId) {
      throw new Error("Stripe sessionId is required for verification.");
    }
    const res = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(params.sessionId)}`,
      {
        headers: { Authorization: `Bearer ${this.secretKey}` },
      }
    );
    const json = (await res.json()) as {
      id?: string;
      payment_status?: string;
      amount_total?: number;
      currency?: string;
      payment_intent?: string;
      subscription?: string;
      error?: { message?: string };
    };
    if (!res.ok) {
      throw new Error(json.error?.message ?? "Failed to verify Stripe session.");
    }
    const paid = json.payment_status === "paid";
    return {
      verified: paid,
      provider: "stripe",
      paymentId: json.payment_intent ?? null,
      orderId: json.id ?? null,
      providerSubscriptionId: json.subscription ?? null,
      status: paid ? "CAPTURED" : "PENDING",
      amount: Number(json.amount_total ?? 0) / 100,
      currency: (json.currency ?? "USD").toUpperCase(),
      paymentMethod: "card",
      failureReason: null,
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | null) {
    return verifyStripeWebhookSignature(
      rawBody,
      signatureHeader,
      this.webhookSecret
    );
  }

  normalizeWebhookEvent(rawBody: string) {
    return normalizePaymentWebhookPayload("stripe", rawBody);
  }
}

class RazorpayPaymentProvider implements PaymentProviderAdapter {
  readonly provider = "razorpay" as const;

  constructor(
    private readonly keyId: string,
    private readonly keySecret: string,
    private readonly webhookSecret: string
  ) {}

  private authHeader(): string {
    return `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")}`;
  }

  async createCheckoutSession(
    params: CreateCheckoutParams
  ): Promise<CheckoutSessionResult> {
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: this.authHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: Math.round(params.totalAmount * 100),
        currency: params.currency.toUpperCase(),
        receipt: params.idempotencyKey.slice(0, 40),
        notes: {
          organizationId: params.organizationId,
          planCode: params.planCode,
          billingInterval: params.billingInterval,
        },
      }),
    });

    const json = (await res.json()) as {
      id?: string;
      error?: { description?: string };
    };
    if (!res.ok || !json.id) {
      throw new Error(
        json.error?.description ?? "Razorpay order creation failed."
      );
    }

    return {
      provider: "razorpay",
      sessionId: json.id,
      orderId: json.id,
      checkoutUrl: null,
      amount: params.totalAmount,
      currency: params.currency,
    };
  }

  async verifyPayment(
    params: VerifyPaymentParams
  ): Promise<VerifiedPaymentResult> {
    if (!params.paymentId) {
      throw new Error("Razorpay paymentId is required for verification.");
    }
    const res = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(params.paymentId)}`,
      {
        headers: { Authorization: this.authHeader() },
      }
    );
    const json = (await res.json()) as {
      id?: string;
      order_id?: string;
      status?: string;
      amount?: number;
      currency?: string;
      method?: string;
      error_description?: string;
      error?: { description?: string };
    };
    if (!res.ok) {
      throw new Error(
        json.error?.description ?? "Failed to verify Razorpay payment."
      );
    }
    const captured = json.status === "captured";
    return {
      verified: captured,
      provider: "razorpay",
      paymentId: json.id ?? null,
      orderId: json.order_id ?? null,
      providerSubscriptionId: null,
      status: captured
        ? "CAPTURED"
        : json.status === "authorized"
          ? "AUTHORIZED"
          : json.status === "failed"
            ? "FAILED"
            : "PENDING",
      amount: Number(json.amount ?? 0) / 100,
      currency: (json.currency ?? "INR").toUpperCase(),
      paymentMethod: json.method ?? null,
      failureReason: json.error_description ?? null,
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | null) {
    return verifyRazorpayWebhookSignature(
      rawBody,
      signatureHeader,
      this.webhookSecret
    );
  }

  normalizeWebhookEvent(rawBody: string) {
    return normalizePaymentWebhookPayload("razorpay", rawBody);
  }
}

export function getActivePaymentProviderAdapter(): PaymentProviderAdapter {
  const cfg = getPaymentProviderConfig();
  if (!cfg.configured || !cfg.provider) {
    throw new PaymentProviderNotConfiguredError(
      cfg.error ?? "Payment provider is not configured."
    );
  }

  const keyId = process.env.PAYMENT_API_KEY?.trim() ?? "";
  const apiSecret = process.env.PAYMENT_API_SECRET?.trim() ?? "";
  const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET?.trim() ?? "";

  if (cfg.provider === "stripe") {
    return new StripePaymentProvider(apiSecret, webhookSecret);
  }
  return new RazorpayPaymentProvider(keyId, apiSecret, webhookSecret);
}
