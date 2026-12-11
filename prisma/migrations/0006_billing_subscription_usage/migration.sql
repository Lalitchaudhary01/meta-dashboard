-- Phase 9: SaaS Billing, Subscription Plans, Payment Transactions, Tax Invoices & Usage Tracking

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SubscriptionPlanTier') THEN
    CREATE TYPE "SubscriptionPlanTier" AS ENUM ('FREE', 'STARTER', 'GROWTH', 'BUSINESS', 'ENTERPRISE');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'BillingInterval') THEN
    CREATE TYPE "BillingInterval" AS ENUM ('MONTHLY', 'ANNUAL');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SubscriptionStatus') THEN
    CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED', 'PAUSED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PaymentStatus') THEN
    CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED', 'CANCELLED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'UsageMetricType') THEN
    CREATE TYPE "UsageMetricType" AS ENUM ('OUTBOUND_MESSAGES', 'INBOUND_MESSAGES', 'CONTACTS', 'TEAM_MEMBERS', 'WHATSAPP_ACCOUNTS', 'CAMPAIGNS', 'WORKFLOWS', 'API_REQUESTS', 'STORAGE_BYTES');
  END IF;
END $$;

ALTER TYPE "InvoiceStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';
ALTER TYPE "InvoiceStatus" ADD VALUE IF NOT EXISTS 'REFUNDED';

ALTER TABLE "BillingProfile"
  ADD COLUMN IF NOT EXISTS "legalName" TEXT,
  ADD COLUMN IF NOT EXISTS "gstin" TEXT,
  ADD COLUMN IF NOT EXISTS "pinCode" TEXT,
  ADD COLUMN IF NOT EXISTS "taxRatePercent" DECIMAL(5, 2) NOT NULL DEFAULT 18.00;

CREATE TABLE IF NOT EXISTS "SubscriptionPlan" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" "SubscriptionPlanTier" NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "monthlyPrice" DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  "annualPrice" DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  "maxTeamMembers" INTEGER NOT NULL DEFAULT 3,
  "maxWhatsappAccounts" INTEGER NOT NULL DEFAULT 1,
  "monthlyMessageLimit" INTEGER NOT NULL DEFAULT 1000,
  "maxContacts" INTEGER NOT NULL DEFAULT 1000,
  "maxActiveCampaigns" INTEGER NOT NULL DEFAULT 2,
  "maxActiveWorkflows" INTEGER NOT NULL DEFAULT 2,
  "monthlyApiLimit" INTEGER NOT NULL DEFAULT 0,
  "maxStorageMb" INTEGER NOT NULL DEFAULT 250,
  "analyticsLevel" TEXT NOT NULL DEFAULT 'basic',
  "apiAccess" BOOLEAN NOT NULL DEFAULT false,
  "webhookAccess" BOOLEAN NOT NULL DEFAULT false,
  "supportLevel" TEXT NOT NULL DEFAULT 'Community',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "isCustomPricing" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "features" JSONB NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SubscriptionPlan_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SubscriptionPlan_code_key" ON "SubscriptionPlan"("code");

CREATE TABLE IF NOT EXISTS "Subscription" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL,
  "planId" UUID NOT NULL,
  "billingInterval" "BillingInterval" NOT NULL DEFAULT 'MONTHLY',
  "status" "SubscriptionStatus" NOT NULL DEFAULT 'TRIALING',
  "provider" TEXT,
  "providerCustomerId" TEXT,
  "providerSubscriptionId" TEXT,
  "paymentMethodSummary" TEXT,
  "trialEndsAt" TIMESTAMP(3),
  "currentPeriodStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "currentPeriodEnd" TIMESTAMP(3) NOT NULL,
  "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
  "cancelledAt" TIMESTAMP(3),
  "gracePeriodEndsAt" TIMESTAMP(3),
  "pendingPlanId" UUID,
  "pendingBillingInterval" "BillingInterval",
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Subscription_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Subscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SubscriptionPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Subscription_organizationId_key" ON "Subscription"("organizationId");
CREATE UNIQUE INDEX IF NOT EXISTS "Subscription_providerSubscriptionId_key" ON "Subscription"("providerSubscriptionId");
CREATE INDEX IF NOT EXISTS "Subscription_status_currentPeriodEnd_idx" ON "Subscription"("status", "currentPeriodEnd");

CREATE TABLE IF NOT EXISTS "SubscriptionHistory" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL,
  "subscriptionId" UUID NOT NULL,
  "fromPlanCode" TEXT,
  "toPlanCode" TEXT,
  "fromStatus" "SubscriptionStatus",
  "toStatus" "SubscriptionStatus" NOT NULL,
  "reason" TEXT,
  "actorId" UUID,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SubscriptionHistory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SubscriptionHistory_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SubscriptionHistory_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SubscriptionHistory_organizationId_createdAt_idx" ON "SubscriptionHistory"("organizationId", "createdAt");
CREATE INDEX IF NOT EXISTS "SubscriptionHistory_subscriptionId_createdAt_idx" ON "SubscriptionHistory"("subscriptionId", "createdAt");

CREATE TABLE IF NOT EXISTS "PaymentTransaction" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL,
  "subscriptionId" UUID,
  "planCode" "SubscriptionPlanTier",
  "billingInterval" "BillingInterval" NOT NULL DEFAULT 'MONTHLY',
  "provider" TEXT NOT NULL,
  "providerOrderId" TEXT,
  "providerPaymentId" TEXT,
  "providerSessionId" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "amount" DECIMAL(12, 2) NOT NULL,
  "subtotal" DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  "taxAmount" DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "paymentMethod" TEXT,
  "failureCode" TEXT,
  "failureReason" TEXT,
  "refundedAmount" DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  "paidAt" TIMESTAMP(3),
  "refundedAt" TIMESTAMP(3),
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentTransaction_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PaymentTransaction_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PaymentTransaction_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "PaymentTransaction_idempotencyKey_key" ON "PaymentTransaction"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "PaymentTransaction_organizationId_createdAt_idx" ON "PaymentTransaction"("organizationId", "createdAt");
CREATE INDEX IF NOT EXISTS "PaymentTransaction_providerOrderId_idx" ON "PaymentTransaction"("providerOrderId");
CREATE INDEX IF NOT EXISTS "PaymentTransaction_providerPaymentId_idx" ON "PaymentTransaction"("providerPaymentId");

ALTER TABLE "Invoice"
  ADD COLUMN IF NOT EXISTS "subscriptionId" UUID,
  ADD COLUMN IF NOT EXISTS "paymentId" UUID,
  ADD COLUMN IF NOT EXISTS "subtotal" DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS "taxAmount" DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS "taxRatePercent" DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS "taxLabel" TEXT NOT NULL DEFAULT 'GST',
  ADD COLUMN IF NOT EXISTS "legalNameSnapshot" TEXT,
  ADD COLUMN IF NOT EXISTS "gstinSnapshot" TEXT,
  ADD COLUMN IF NOT EXISTS "stateSnapshot" TEXT,
  ADD COLUMN IF NOT EXISTS "pinCodeSnapshot" TEXT,
  ADD COLUMN IF NOT EXISTS "transactionRef" TEXT;

CREATE INDEX IF NOT EXISTS "Invoice_organizationId_issuedAt_idx" ON "Invoice"("organizationId", "issuedAt");

CREATE TABLE IF NOT EXISTS "UsageEvent" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL,
  "metric" "UsageMetricType" NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "idempotencyKey" TEXT NOT NULL,
  "periodKey" TEXT NOT NULL,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UsageEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "UsageEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "UsageEvent_idempotencyKey_key" ON "UsageEvent"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "UsageEvent_organizationId_periodKey_metric_idx" ON "UsageEvent"("organizationId", "periodKey", "metric");

CREATE TABLE IF NOT EXISTS "MonthlyUsageCounter" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL,
  "periodKey" TEXT NOT NULL,
  "metric" "UsageMetricType" NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  "warned80At" TIMESTAMP(3),
  "warned100At" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MonthlyUsageCounter_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MonthlyUsageCounter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "MonthlyUsageCounter_organizationId_periodKey_metric_key"
  ON "MonthlyUsageCounter"("organizationId", "periodKey", "metric");
