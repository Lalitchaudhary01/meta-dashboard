import type {
  BillingInterval,
  SubscriptionPlanTier,
} from "@prisma/client";

export type SupportedPaymentProvider = "stripe" | "razorpay";

export interface PaymentConfigStatus {
  configured: boolean;
  provider: SupportedPaymentProvider | null;
  missingKeys: string[];
  defaultTaxRatePercent: number;
  trialDays: number;
  graceDays: number;
  error: string | null;
}

export interface CreateCheckoutParams {
  organizationId: string;
  planCode: SubscriptionPlanTier;
  planName: string;
  billingInterval: BillingInterval;
  currency: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  customerEmail: string;
  customerName: string;
  idempotencyKey: string;
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutSessionResult {
  provider: SupportedPaymentProvider;
  sessionId: string | null;
  orderId: string | null;
  checkoutUrl: string | null;
  amount: number;
  currency: string;
}

export interface VerifyPaymentParams {
  provider: SupportedPaymentProvider;
  sessionId?: string;
  orderId?: string;
  paymentId?: string;
}

export interface VerifiedPaymentResult {
  verified: boolean;
  provider: SupportedPaymentProvider;
  paymentId: string | null;
  orderId: string | null;
  providerSubscriptionId: string | null;
  status: "CAPTURED" | "AUTHORIZED" | "FAILED" | "PENDING";
  amount: number;
  currency: string;
  paymentMethod: string | null;
  failureReason: string | null;
}

export interface NormalizedBillingWebhookEvent {
  externalEventId: string;
  provider: SupportedPaymentProvider;
  eventType:
    | "PAYMENT_CAPTURED"
    | "PAYMENT_FAILED"
    | "PAYMENT_REFUNDED"
    | "SUBSCRIPTION_ACTIVATED"
    | "SUBSCRIPTION_RENEWED"
    | "SUBSCRIPTION_PAST_DUE"
    | "SUBSCRIPTION_CANCELLED"
    | "SUBSCRIPTION_PAUSED"
    | "UNHANDLED";
  organizationId?: string;
  planCode?: SubscriptionPlanTier;
  billingInterval?: BillingInterval;
  providerSubscriptionId?: string;
  providerCustomerId?: string;
  providerOrderId?: string;
  providerPaymentId?: string;
  providerSessionId?: string;
  amount?: number;
  currency?: string;
  paymentMethod?: string;
  failureCode?: string;
  failureReason?: string;
  refundAmount?: number;
  rawPayload: Record<string, unknown>;
}

export interface PaymentProviderAdapter {
  readonly provider: SupportedPaymentProvider;
  createCheckoutSession(
    params: CreateCheckoutParams
  ): Promise<CheckoutSessionResult>;
  verifyPayment(params: VerifyPaymentParams): Promise<VerifiedPaymentResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean;
  normalizeWebhookEvent(rawBody: string): NormalizedBillingWebhookEvent;
}
