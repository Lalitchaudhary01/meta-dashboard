import type {
  BillingInterval,
  InvoiceStatus,
  PaymentStatus,
  SubscriptionPlanTier,
  SubscriptionStatus,
  UsageMetricType,
} from "@prisma/client";
import type { SupportedPaymentProvider } from "@/server/integrations/payments";

export interface SubscriptionPlanDTO {
  id: string;
  code: SubscriptionPlanTier;
  name: string;
  description: string;
  currency: string;
  monthlyPrice: number;
  annualPrice: number;
  maxTeamMembers: number;
  maxWhatsappAccounts: number;
  monthlyMessageLimit: number;
  maxContacts: number;
  maxActiveCampaigns: number;
  maxActiveWorkflows: number;
  monthlyApiLimit: number;
  maxStorageMb: number;
  analyticsLevel: string;
  apiAccess: boolean;
  webhookAccess: boolean;
  supportLevel: string;
  isCustomPricing: boolean;
  features: string[];
}

export interface SubscriptionHistoryEntryDTO {
  id: string;
  fromPlanCode: string | null;
  toPlanCode: string | null;
  fromStatus: SubscriptionStatus | null;
  toStatus: SubscriptionStatus;
  reason: string | null;
  createdAt: string;
}

export interface OrganizationSubscriptionDTO {
  id: string;
  organizationId: string;
  plan: SubscriptionPlanDTO;
  billingInterval: BillingInterval;
  status: SubscriptionStatus;
  provider: string | null;
  paymentMethodSummary: string | null;
  trialEndsAt: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  cancelledAt: string | null;
  gracePeriodEndsAt: string | null;
  isWithinGracePeriod: boolean;
  history: SubscriptionHistoryEntryDTO[];
  paymentProviderStatus: {
    configured: boolean;
    provider: SupportedPaymentProvider | null;
    error: string | null;
  };
}

export interface BillingProfileDTO {
  businessName: string;
  legalName: string;
  gstin: string;
  billingContact: string;
  billingEmail: string;
  billingAddress: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  pinCode: string;
  currency: string;
  taxRatePercent: number;
}

export interface PaymentTransactionDTO {
  id: string;
  provider: string;
  planCode: string | null;
  billingInterval: BillingInterval;
  amount: number;
  subtotal: number;
  taxAmount: number;
  currency: string;
  status: PaymentStatus;
  paymentMethod: string | null;
  providerPaymentId: string | null;
  providerOrderId: string | null;
  failureCode: string | null;
  failureReason: string | null;
  refundedAmount: number;
  paidAt: string | null;
  createdAt: string;
}

export interface BillingInvoiceLineItemDTO {
  description: string;
  quantity: string;
  amount: number;
}

export interface BillingInvoiceDTO {
  id: string;
  invoiceNumber: string;
  billingPeriod: string;
  subtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  taxLabel: string;
  amount: number;
  currency: string;
  status: InvoiceStatus;
  legalNameSnapshot: string | null;
  gstinSnapshot: string | null;
  stateSnapshot: string | null;
  pinCodeSnapshot: string | null;
  transactionRef: string | null;
  notes: string | null;
  lineItems: BillingInvoiceLineItemDTO[];
  issuedAt: string;
  dueAt: string;
  paidAt: string | null;
  canDownload: boolean;
}

export interface UsageQuotaItemDTO {
  metric: UsageMetricType;
  label: string;
  used: number;
  limit: number | null;
  remaining: number | null;
  percentUsed: number;
  warningTriggered: boolean;
  exceeded: boolean;
  unit: string;
}

export interface UsageSummaryDTO {
  periodKey: string;
  planCode: SubscriptionPlanTier;
  planName: string;
  subscriptionStatus: SubscriptionStatus;
  quotas: UsageQuotaItemDTO[];
  storageUsedMb: number;
  storageLimitMb: number;
  outboundMessagesThisMonth: number;
  inboundMessagesThisMonth: number;
  apiRequestsThisMonth: number;
}

export interface UsageHistoryRowDTO {
  id: string;
  date: string;
  metric: UsageMetricType;
  quantity: number;
  periodKey: string;
}

export interface CheckoutSessionDTO {
  configured: boolean;
  provider: SupportedPaymentProvider | null;
  sessionId: string | null;
  orderId: string | null;
  checkoutUrl: string | null;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  transactionId: string;
}
