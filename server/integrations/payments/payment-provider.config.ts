import type {
  PaymentConfigStatus,
  SupportedPaymentProvider,
} from "./payment-provider.types";

export class PaymentProviderNotConfiguredError extends Error {
  readonly code = "PAYMENT_NOT_CONFIGURED";
  constructor(message: string) {
    super(message);
    this.name = "PaymentProviderNotConfiguredError";
  }
}

function parseBoundedNumber(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function getPaymentProviderConfig(): PaymentConfigStatus {
  const rawProvider = process.env.PAYMENT_PROVIDER?.trim().toLowerCase();
  const provider: SupportedPaymentProvider | null =
    rawProvider === "stripe" || rawProvider === "razorpay" ? rawProvider : null;

  const defaultTaxRatePercent = parseBoundedNumber(
    process.env.BILLING_TAX_RATE_PERCENT,
    18,
    0,
    50
  );
  const trialDays = Math.floor(
    parseBoundedNumber(process.env.BILLING_TRIAL_DAYS, 14, 0, 90)
  );
  const graceDays = Math.floor(
    parseBoundedNumber(process.env.BILLING_GRACE_DAYS, 3, 0, 30)
  );

  const missingKeys: string[] = [];
  if (!provider) {
    missingKeys.push("PAYMENT_PROVIDER");
  }

  const apiKey = process.env.PAYMENT_API_KEY?.trim();
  const apiSecret = process.env.PAYMENT_API_SECRET?.trim();
  const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET?.trim();

  if (provider === "stripe") {
    if (!apiSecret) missingKeys.push("PAYMENT_API_SECRET");
    if (!webhookSecret) missingKeys.push("PAYMENT_WEBHOOK_SECRET");
  } else if (provider === "razorpay") {
    if (!apiKey) missingKeys.push("PAYMENT_API_KEY");
    if (!apiSecret) missingKeys.push("PAYMENT_API_SECRET");
    if (!webhookSecret) missingKeys.push("PAYMENT_WEBHOOK_SECRET");
  } else {
    if (!apiSecret) missingKeys.push("PAYMENT_API_SECRET");
    if (!webhookSecret) missingKeys.push("PAYMENT_WEBHOOK_SECRET");
  }

  const configured = missingKeys.length === 0 && provider !== null;
  const error = configured
    ? null
    : `Payment provider is not configured (missing: ${missingKeys.join(", ")}). Paid checkouts are disabled until valid payment provider credentials are set in environment variables.`;

  return {
    configured,
    provider,
    missingKeys,
    defaultTaxRatePercent,
    trialDays,
    graceDays,
    error,
  };
}
