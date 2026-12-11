import type { SubscriptionPlanTier } from "@prisma/client";

export interface ConfigurablePlanSeed {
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
  analyticsLevel: "basic" | "standard" | "advanced" | "custom";
  apiAccess: boolean;
  webhookAccess: boolean;
  supportLevel: string;
  isCustomPricing: boolean;
  sortOrder: number;
  features: readonly string[];
}

export const PLAN_TIER_RANK: Record<SubscriptionPlanTier, number> = {
  FREE: 0,
  STARTER: 1,
  GROWTH: 2,
  BUSINESS: 3,
  ENTERPRISE: 4,
};

/**
 * Configurable baseline SaaS plans seeded to SubscriptionPlan on first boot.
 * Commercial values can be updated in PostgreSQL without code changes;
 * ENTERPRISE is marked custom/contact-sales unless configured.
 */
export const DEFAULT_CONFIGURABLE_PLANS: readonly ConfigurablePlanSeed[] = [
  {
    code: "FREE",
    name: "Free",
    description:
      "Evaluation tier for testing WhatsApp Inbox & basic CRM features.",
    currency: "INR",
    monthlyPrice: 0,
    annualPrice: 0,
    maxTeamMembers: 2,
    maxWhatsappAccounts: 1,
    monthlyMessageLimit: 500,
    maxContacts: 500,
    maxActiveCampaigns: 1,
    maxActiveWorkflows: 1,
    monthlyApiLimit: 0,
    maxStorageMb: 100,
    analyticsLevel: "basic",
    apiAccess: false,
    webhookAccess: false,
    supportLevel: "Community",
    isCustomPricing: false,
    sortOrder: 0,
    features: [
      "Up to 2 team members",
      "1 WhatsApp Cloud API account",
      "500 outbound messages / month",
      "500 CRM contacts",
      "Basic delivery analytics",
    ],
  },
  {
    code: "STARTER",
    name: "Starter",
    description:
      "Growing teams running customer support and scheduled broadcasts.",
    currency: "INR",
    monthlyPrice: 1499,
    annualPrice: 14990,
    maxTeamMembers: 5,
    maxWhatsappAccounts: 2,
    monthlyMessageLimit: 10_000,
    maxContacts: 10_000,
    maxActiveCampaigns: 5,
    maxActiveWorkflows: 5,
    monthlyApiLimit: 10_000,
    maxStorageMb: 1024,
    analyticsLevel: "standard",
    apiAccess: true,
    webhookAccess: true,
    supportLevel: "Email Support",
    isCustomPricing: false,
    sortOrder: 1,
    features: [
      "Up to 5 team members",
      "2 WhatsApp Cloud API accounts",
      "10,000 outbound messages / month",
      "10,000 CRM contacts",
      "API & Webhook access",
    ],
  },
  {
    code: "GROWTH",
    name: "Growth",
    description:
      "Scaling businesses automating multi-step workflows and campaigns.",
    currency: "INR",
    monthlyPrice: 3999,
    annualPrice: 39990,
    maxTeamMembers: 15,
    maxWhatsappAccounts: 5,
    monthlyMessageLimit: 50_000,
    maxContacts: 50_000,
    maxActiveCampaigns: 20,
    maxActiveWorkflows: 20,
    monthlyApiLimit: 100_000,
    maxStorageMb: 5120,
    analyticsLevel: "advanced",
    apiAccess: true,
    webhookAccess: true,
    supportLevel: "Priority Email & Chat",
    isCustomPricing: false,
    sortOrder: 2,
    features: [
      "Up to 15 team members",
      "5 WhatsApp Cloud API accounts",
      "50,000 outbound messages / month",
      "Advanced team & campaign reports",
      "20 active automation workflows",
    ],
  },
  {
    code: "BUSINESS",
    name: "Business",
    description:
      "High-throughput messaging organizations with SLA reporting and exports.",
    currency: "INR",
    monthlyPrice: 8999,
    annualPrice: 89990,
    maxTeamMembers: 50,
    maxWhatsappAccounts: 15,
    monthlyMessageLimit: 250_000,
    maxContacts: 250_000,
    maxActiveCampaigns: 100,
    maxActiveWorkflows: 100,
    monthlyApiLimit: 500_000,
    maxStorageMb: 20_480,
    analyticsLevel: "advanced",
    apiAccess: true,
    webhookAccess: true,
    supportLevel: "Dedicated Onboarding",
    isCustomPricing: false,
    sortOrder: 3,
    features: [
      "Up to 50 team members",
      "15 WhatsApp Cloud API accounts",
      "250,000 outbound messages / month",
      "Full analytics, exports & API keys",
      "Dedicated onboarding support",
    ],
  },
  {
    code: "ENTERPRISE",
    name: "Enterprise",
    description:
      "Custom commercial deployment with tailored rate limits and SLAs.",
    currency: "INR",
    monthlyPrice: 0,
    annualPrice: 0,
    maxTeamMembers: 500,
    maxWhatsappAccounts: 100,
    monthlyMessageLimit: 5_000_000,
    maxContacts: 2_000_000,
    maxActiveCampaigns: 1000,
    maxActiveWorkflows: 1000,
    monthlyApiLimit: 5_000_000,
    maxStorageMb: 102_400,
    analyticsLevel: "custom",
    apiAccess: true,
    webhookAccess: true,
    supportLevel: "24/7 Account Engineer",
    isCustomPricing: true,
    sortOrder: 4,
    features: [
      "Custom seat & WABA allocations",
      "High-volume dedicated queues",
      "Custom analytics & audit SLAs",
      "Configurable invoicing & procurement",
    ],
  },
];

export const QUOTA_ENFORCEMENT_RULES = {
  outboundMessages:
    "Consumed atomically per outbound WhatsApp text/template/campaign/scheduled dispatch. Never blocks incoming customer messages.",
  inboundMessages:
    "Tracked idempotently from Meta webhooks for visibility; never blocked by outbound quota exhaustion.",
  teamMembers:
    "Counts active OrganizationMember + PENDING Invitation records against maxTeamMembers before sending invites.",
  whatsappAccounts:
    "Counts configured WhatsAppAccount records against maxWhatsappAccounts before onboarding new numbers.",
  contacts:
    "Counts active non-deleted Contact records against maxContacts before creating or importing contacts.",
  campaigns:
    "Checks active campaign count against maxActiveCampaigns AND remaining monthly outbound message quota before launch/schedule.",
  workflows:
    "Counts ACTIVE Workflow records against maxActiveWorkflows before workflow activation.",
  apiRequests:
    "Requires plan.apiAccess = true and enforces monthlyApiLimit per billing month.",
} as const;
