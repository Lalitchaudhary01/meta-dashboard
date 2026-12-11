"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import type { BillingInterval } from "@prisma/client";
import {
  AlertTriangle,
  BellRing,
  Check,
  CreditCard,
  Download,
  ExternalLink,
  History,
  Info,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Controller, useForm } from "react-hook-form";

import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import {
  SettingsLayout,
  SettingsSectionCard,
} from "@/components/shared/settings/settings-layout";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useToast } from "@/providers/toast-provider";
import { cn, formatNumber } from "@/lib/utils";
import {
  PLAN_TIER_RANK,
  QUOTA_ENFORCEMENT_RULES,
} from "../constants/plans.constants";
import { useBilling } from "../hooks/use-billing";
import {
  usageAlertsSchema,
  type UsageAlertsFormValues,
} from "../schemas/billing.schema";
import type {
  BillingInvoiceDTO,
  PaymentTransactionDTO,
  SubscriptionPlanDTO,
  UsageHistoryRowDTO,
} from "../types/billing.types";
import { BillingInformation } from "./billing-information";

function subscriptionStatusTone(status: string): StatusTone {
  switch (status) {
    case "ACTIVE":
      return "success";
    case "TRIALING":
      return "info";
    case "PAST_DUE":
    case "PAUSED":
      return "warning";
    case "CANCELLED":
    case "EXPIRED":
      return "danger";
    default:
      return "neutral";
  }
}

function paymentStatusTone(status: string): StatusTone {
  if (status === "CAPTURED") return "success";
  if (status === "FAILED") return "danger";
  if (status === "REFUNDED") return "info";
  return "warning";
}

function UsageAlertsCard({
  alerts,
  onSave,
}: {
  alerts: UsageAlertsFormValues;
  onSave: (next: UsageAlertsFormValues) => Promise<void>;
}) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<UsageAlertsFormValues>({
    resolver: zodResolver(usageAlertsSchema),
    values: alerts,
  });

  return (
    <form
      onSubmit={handleSubmit(async (vals) => {
        await onSave(vals);
        reset(vals);
      })}
    >
      <SettingsSectionCard
        title="Usage Threshold Alerts"
        description="Configure proactive workspace notifications when outbound volume approaches plan capacity."
        headerRight={
          <div className="flex items-center gap-2">
            {isDirty ? <Badge variant="warning">Unsaved changes</Badge> : null}
            <BellRing className="h-4 w-4 text-muted-foreground" />
          </div>
        }
        footer={
          <>
            <span className="text-[11px] text-muted-foreground">
              Automatic non-duplicate alerts fire at 80% and 100% of monthly plan limits.
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!isDirty}
                onClick={() => reset(alerts)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!isDirty || isSubmitting}
              >
                Save Alerts
              </Button>
            </div>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Monthly Usage Threshold (Messages)
              </label>
              <Input
                type="number"
                {...register("monthlyMessageThreshold", {
                  valueAsNumber: true,
                })}
              />
              {errors.monthlyMessageThreshold ? (
                <p className="text-xs text-danger">
                  {errors.monthlyMessageThreshold.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Warning Percentage (%)
              </label>
              <Input
                type="number"
                {...register("warningPercent", { valueAsNumber: true })}
              />
              {errors.warningPercent ? (
                <p className="text-xs text-danger">
                  {errors.warningPercent.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Controller
              control={control}
              name="emailAlerts"
              render={({ field }) => (
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border p-3 text-xs hover:bg-muted/20">
                  <div>
                    <p className="font-medium text-foreground">Email Alerts</p>
                    <p className="text-[11px] text-muted-foreground">
                      Notify billing email on threshold trigger.
                    </p>
                  </div>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    ariaLabel="Enable usage email alerts"
                  />
                </label>
              )}
            />

            <Controller
              control={control}
              name="inAppAlerts"
              render={({ field }) => (
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border p-3 text-xs hover:bg-muted/20">
                  <div>
                    <p className="font-medium text-foreground">In-App Alerts</p>
                    <p className="text-[11px] text-muted-foreground">
                      Create workspace notifications on 80% / 100%.
                    </p>
                  </div>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    ariaLabel="Enable in-app usage alerts"
                  />
                </label>
              )}
            />
          </div>
        </div>
      </SettingsSectionCard>
    </form>
  );
}

export function BillingWorkspace() {
  const { toast } = useToast();
  const {
    subscription,
    plans,
    providerStatus,
    usageSummary,
    alerts,
    profile,
    transactions,
    txPage,
    txTotalPages,
    setTxPage,
    invoices,
    invPage,
    invTotalPages,
    setInvPage,
    usageHistory,
    usagePage,
    usageTotalPages,
    setUsagePage,
    loading,
    error,
    refresh,
    upgradePlan,
    downgradePlan,
    cancelSubscription,
    resumeSubscription,
    saveProfile,
    saveAlerts,
    downloadInvoice,
  } = useBilling();

  const [selectedInterval, setSelectedInterval] =
    useState<BillingInterval>("MONTHLY");
  const [activeInvoice, setActiveInvoice] = useState<BillingInvoiceDTO | null>(
    null
  );
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);

  async function handlePlanAction(plan: SubscriptionPlanDTO) {
    if (!subscription) return;
    const isUpgrade =
      PLAN_TIER_RANK[plan.code] > PLAN_TIER_RANK[subscription.plan.code];

    if (isUpgrade) {
      const res = await upgradePlan({
        targetPlanCode: plan.code,
        billingInterval: selectedInterval,
      });
      if (res.success && res.data) {
        if (res.data.checkout?.checkoutUrl && typeof window !== "undefined") {
          window.open(res.data.checkout.checkoutUrl, "_blank", "noopener");
        }
        toast({
          title: res.data.requiresCheckout
            ? "Checkout Session Created"
            : "Plan Updated",
          description: res.data.message,
          tone: "success",
        });
      } else {
        toast({
          title: "Cannot start checkout",
          description: res.error ?? "Payment provider error.",
          tone: "warning",
        });
      }
      return;
    }

    const res = await downgradePlan({
      targetPlanCode: plan.code,
      billingInterval: selectedInterval,
    });
    if (res.success && res.data) {
      toast({
        title: "Downgrade Processed",
        description: res.data.message,
        tone: "info",
      });
    } else {
      toast({
        title: "Downgrade Blocked",
        description: res.error ?? "Unable to downgrade.",
        tone: "danger",
      });
    }
  }

  const transactionColumns: DataTableColumn<PaymentTransactionDTO>[] = [
    {
      id: "date",
      header: "Date",
      render: (tx) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {new Date(tx.createdAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      id: "plan",
      header: "Plan / Cycle",
      render: (tx) => (
        <span className="text-xs font-medium text-foreground">
          {tx.planCode ?? "Subscription"} · {tx.billingInterval}
        </span>
      ),
    },
    {
      id: "provider",
      header: "Provider / Ref",
      render: (tx) => (
        <span className="font-mono text-[11px] text-muted-foreground">
          {tx.provider} {tx.providerPaymentId ? `(${tx.providerPaymentId})` : ""}
        </span>
      ),
    },
    {
      id: "amount",
      header: "Amount",
      align: "right",
      render: (tx) => (
        <span className="font-medium tabular-nums">
          {tx.currency} {tx.amount.toFixed(2)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (tx) => (
        <StatusBadge
          label={tx.status}
          tone={paymentStatusTone(tx.status)}
          withDot
        />
      ),
    },
  ];

  const invoiceColumns: DataTableColumn<BillingInvoiceDTO>[] = [
    {
      id: "invoiceNumber",
      header: "Invoice #",
      render: (inv) => (
        <span className="font-mono text-xs font-medium text-foreground">
          {inv.invoiceNumber}
        </span>
      ),
    },
    {
      id: "period",
      header: "Billing Period",
      render: (inv) => (
        <span className="text-xs text-muted-foreground">{inv.billingPeriod}</span>
      ),
    },
    {
      id: "tax",
      header: "GST / Tax",
      align: "right",
      render: (inv) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {inv.currency} {inv.taxAmount.toFixed(2)} ({inv.taxRatePercent}%)
        </span>
      ),
    },
    {
      id: "amount",
      header: "Total",
      align: "right",
      render: (inv) => (
        <span className="font-medium tabular-nums">
          {inv.currency} {inv.amount.toFixed(2)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (inv) => (
        <StatusBadge
          label={inv.status}
          tone={inv.status === "PAID" ? "success" : "warning"}
          withDot
        />
      ),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      render: (inv) => (
        <div
          className="flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setActiveInvoice(inv)}
            className="h-7 px-2 text-xs"
          >
            View
          </Button>
          {inv.canDownload ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Download ${inv.invoiceNumber}`}
              onClick={async () => {
                const res = await downloadInvoice(inv.id);
                if (!res.success) {
                  toast({
                    title: "Download unavailable",
                    description: res.error,
                    tone: "danger",
                  });
                }
              }}
              className="h-7 w-7"
            >
              <Download className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const usageColumns: DataTableColumn<UsageHistoryRowDTO>[] = [
    {
      id: "date",
      header: "Timestamp",
      render: (u) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {new Date(u.date).toLocaleString()}
        </span>
      ),
    },
    {
      id: "metric",
      header: "Metric",
      render: (u) => <StatusBadge label={u.metric} tone="info" withDot={false} />,
    },
    {
      id: "period",
      header: "Billing Month",
      render: (u) => (
        <span className="font-mono text-xs text-muted-foreground">
          {u.periodKey}
        </span>
      ),
    },
    {
      id: "quantity",
      header: "Quantity",
      align: "right",
      render: (u) => <span className="font-medium tabular-nums">{u.quantity}</span>,
    },
  ];

  return (
    <SettingsLayout
      title="Billing, Subscription & Usage"
      description="Manage SaaS plan entitlements, payment provider checkout, GST invoices, and live quota metering."
      maxWidthClass="max-w-5xl"
    >
      {error ? (
        <div className="rounded-lg border border-danger/40 bg-danger/10 p-4 text-xs text-danger">
          {error}
        </div>
      ) : null}

      {/* Payment Provider Readiness Alert */}
      {!providerStatus.configured && providerStatus.error ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-4 text-xs text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div className="space-y-1">
            <p className="font-semibold">Payment Checkout Disabled Until Configured</p>
            <p className="text-muted-foreground">{providerStatus.error}</p>
          </div>
        </div>
      ) : null}

      {/* Current Subscription Overview */}
      {loading && !subscription ? (
        <div className="h-44 animate-pulse rounded-xl border border-border bg-card/60" />
      ) : subscription ? (
        <SettingsSectionCard
          title="Current Subscription"
          description="Authoritative plan state verified on server; subscriptions never activate prior to confirmed payment webhooks."
          headerRight={
            <div className="flex items-center gap-2">
              <StatusBadge
                label={subscription.status}
                tone={subscriptionStatusTone(subscription.status)}
                withDot
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={refresh}
                className="h-7 gap-1 text-xs"
              >
                <RefreshCw className="h-3 w-3" />
                Refresh
              </Button>
            </div>
          }
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setHistoryDrawerOpen(true)}
                className="gap-1.5 text-xs"
              >
                <History className="h-3.5 w-3.5" />
                Status History ({subscription.history.length})
              </Button>
              <div className="flex items-center gap-2">
                {subscription.cancelAtPeriodEnd ||
                subscription.status === "CANCELLED" ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={async () => {
                      const res = await resumeSubscription();
                      if (res.success) {
                        toast({
                          title: "Subscription Resumed",
                          tone: "success",
                        });
                      } else {
                        toast({
                          title: "Cannot resume",
                          description: res.error,
                          tone: "warning",
                        });
                      }
                    }}
                  >
                    Resume Subscription
                  </Button>
                ) : subscription.status === "ACTIVE" ||
                  subscription.status === "TRIALING" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-danger hover:text-danger"
                    onClick={async () => {
                      const res = await cancelSubscription({
                        immediate: false,
                        reason: "Cancelled via Billing portal",
                      });
                      if (res.success) {
                        toast({
                          title: "Cancellation Scheduled",
                          description: "Subscription remains active until period end.",
                          tone: "info",
                        });
                      } else {
                        toast({
                          title: "Error",
                          description: res.error,
                          tone: "danger",
                        });
                      }
                    }}
                  >
                    Cancel at Period End
                  </Button>
                ) : null}
              </div>
            </>
          }
        >
          <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <span className="text-[11px] text-muted-foreground">Active Plan</span>
              <p className="mt-0.5 text-base font-semibold text-foreground">
                {subscription.plan.name} ({subscription.plan.code})
              </p>
              <p className="text-[11px] text-muted-foreground">
                {subscription.billingInterval} cycle
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                {subscription.status === "TRIALING" && subscription.trialEndsAt
                  ? "Trial Ends"
                  : "Renewal / Period End"}
              </span>
              <p className="mt-0.5 font-medium text-foreground tabular-nums">
                {new Date(
                  subscription.status === "TRIALING" && subscription.trialEndsAt
                    ? subscription.trialEndsAt
                    : subscription.currentPeriodEnd
                ).toLocaleDateString()}
              </p>
              {subscription.cancelAtPeriodEnd ? (
                <p className="text-[11px] text-warning">Cancels at period end</p>
              ) : null}
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                Payment Method / Provider
              </span>
              <p className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
                <CreditCard className="h-3.5 w-3.5 text-tertiary" />
                {subscription.provider
                  ? `${subscription.provider} · ${subscription.paymentMethodSummary ?? "Configured"}`
                  : "No active paid method"}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                Analytics &amp; API Access
              </span>
              <p className="mt-0.5 font-medium text-foreground capitalize">
                {subscription.plan.analyticsLevel} analytics ·{" "}
                {subscription.plan.apiAccess ? "API Enabled" : "No API"}
              </p>
            </div>
          </div>
        </SettingsSectionCard>
      ) : null}

      {/* Usage Summary & Quota Progress Bars */}
      {usageSummary ? (
        <SettingsSectionCard
          title={`Live Usage & Quotas (${usageSummary.periodKey})`}
          description="Atomic database usage counters and organization resource counts enforced on every backend mutation."
          headerRight={
            <ShieldCheck className="h-4 w-4 text-primary" />
          }
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {usageSummary.quotas.map((q) => (
              <div
                key={q.metric}
                className="space-y-1.5 rounded-lg border border-border bg-background/50 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">{q.label}</span>
                  <span className="tabular-nums text-muted-foreground">
                    <strong className="text-foreground">
                      {formatNumber(q.used)}
                    </strong>{" "}
                    {q.limit !== null ? `/ ${formatNumber(q.limit)}` : "(Unlimited)"}
                  </span>
                </div>
                {q.limit !== null ? (
                  <>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          q.exceeded
                            ? "bg-danger"
                            : q.warningTriggered
                              ? "bg-warning"
                              : "bg-primary"
                        )}
                        style={{ width: `${Math.min(100, q.percentUsed)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-tertiary">
                      <span>{q.percentUsed}% used</span>
                      <span>
                        {q.remaining !== null
                          ? `${formatNumber(q.remaining)} ${q.unit} remaining`
                          : ""}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Tracked for visibility; inbound customer replies are never throttled.
                  </p>
                )}
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            {QUOTA_ENFORCEMENT_RULES.outboundMessages}
          </p>
        </SettingsSectionCard>
      ) : null}

      {/* Configurable SaaS Plans & Upgrade/Downgrade */}
      <SettingsSectionCard
        title="Subscription Plans & Upgrades"
        description="Configurable SaaS tiers. Paid tier upgrades initiate server-verified checkout sessions and activate on webhook confirmation."
        headerRight={
          <div className="inline-flex rounded-md border border-border bg-background p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSelectedInterval("MONTHLY")}
              className={cn(
                "cursor-pointer rounded px-2.5 py-1 font-medium",
                selectedInterval === "MONTHLY"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground"
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setSelectedInterval("ANNUAL")}
              className={cn(
                "cursor-pointer rounded px-2.5 py-1 font-medium",
                selectedInterval === "ANNUAL"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground"
              )}
            >
              Annual
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => {
            const isCurrent = subscription?.plan.code === plan.code;
            const price =
              selectedInterval === "ANNUAL"
                ? plan.annualPrice
                : plan.monthlyPrice;
            const isHigher = subscription
              ? PLAN_TIER_RANK[plan.code] >
                PLAN_TIER_RANK[subscription.plan.code]
              : false;
            const needsPaidProvider = price > 0 && !providerStatus.configured;

            return (
              <div
                key={plan.id}
                className={cn(
                  "flex flex-col justify-between rounded-xl border p-4 text-xs",
                  isCurrent
                    ? "border-primary bg-primary-light/15"
                    : "border-border bg-background/50"
                )}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      {plan.name}
                    </h3>
                    {isCurrent ? (
                      <Badge variant="default" className="text-[10px]">
                        Current
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-[11.5px] text-muted-foreground">
                    {plan.description}
                  </p>
                  <p className="text-lg font-semibold text-foreground tabular-nums">
                    {plan.isCustomPricing
                      ? "Custom Pricing"
                      : price === 0
                        ? "Free"
                        : `${plan.currency} ${formatNumber(price)} / ${selectedInterval === "ANNUAL" ? "yr" : "mo"}`}
                  </p>
                  <ul className="space-y-1 border-t border-border pt-2.5 text-[11px] text-muted-foreground">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-1.5">
                        <Check className="h-3 w-3 shrink-0 text-primary" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-4 pt-2">
                  {plan.isCustomPricing ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled
                      className="w-full text-xs"
                    >
                      Contact Sales (Configurable)
                    </Button>
                  ) : isCurrent ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled
                      className="w-full text-xs"
                    >
                      Active Tier
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant={isHigher ? "default" : "outline"}
                      disabled={isHigher && needsPaidProvider}
                      onClick={() => handlePlanAction(plan)}
                      className="w-full text-xs"
                    >
                      {isHigher
                        ? needsPaidProvider
                          ? "Checkout Disabled (No Provider)"
                          : `Upgrade to ${plan.name}`
                        : `Downgrade to ${plan.name}`}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SettingsSectionCard>

      {/* Usage Threshold Alerts */}
      <UsageAlertsCard
        key={JSON.stringify(alerts)}
        alerts={alerts}
        onSave={async (next) => {
          const res = await saveAlerts(next);
          if (res.success) {
            toast({ title: "Usage alert settings saved", tone: "success" });
          } else {
            toast({ title: "Save failed", description: res.error, tone: "danger" });
          }
        }}
      />

      {/* Billing & GST Profile */}
      {profile ? (
        <BillingInformation
          key={JSON.stringify(profile)}
          billingInfo={profile}
          onSave={async (next) => {
            const res = await saveProfile(next);
            if (res.success) {
              toast({
                title: "Billing & GST profile saved",
                tone: "success",
              });
            } else {
              toast({
                title: "Save failed",
                description: res.error,
                tone: "danger",
              });
            }
          }}
        />
      ) : null}

      {/* Payment History Table */}
      <SettingsSectionCard
        title="Payment History"
        description="Verified provider payment transactions and refund statuses."
      >
        <div className="-mx-5 -mb-5">
          <DataTable
            rows={transactions}
            columns={transactionColumns}
            getRowId={(r) => r.id}
            ariaLabel="Payment transactions table"
            emptyState={
              <EmptyState
                title="No payment transactions yet"
                description="Completed and pending payment transactions will appear here."
              />
            }
          />
        </div>
        {txTotalPages > 1 ? (
          <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Page {txPage} of {txTotalPages}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={txPage <= 1}
                onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                className="h-7 text-xs"
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={txPage >= txTotalPages}
                onClick={() => setTxPage((p) => Math.min(txTotalPages, p + 1))}
                className="h-7 text-xs"
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </SettingsSectionCard>

      {/* Invoices Table */}
      <SettingsSectionCard
        title="Tax Invoices"
        description="Issued exclusively for confirmed PAID transactions with subtotal and GST breakdown."
      >
        <div className="-mx-5 -mb-5">
          <DataTable
            rows={invoices}
            columns={invoiceColumns}
            getRowId={(r) => r.id}
            onRowClick={(inv) => setActiveInvoice(inv)}
            ariaLabel="Tax invoices table"
            emptyState={
              <EmptyState
                title="No verified invoices issued"
                description="Invoices generate automatically after confirmed payment webhooks."
              />
            }
          />
        </div>
        {invTotalPages > 1 ? (
          <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Page {invPage} of {invTotalPages}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={invPage <= 1}
                onClick={() => setInvPage((p) => Math.max(1, p - 1))}
                className="h-7 text-xs"
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={invPage >= invTotalPages}
                onClick={() => setInvPage((p) => Math.min(invTotalPages, p + 1))}
                className="h-7 text-xs"
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </SettingsSectionCard>

      {/* Usage Event Ledger */}
      <SettingsSectionCard
        title="Recent Usage Events"
        description="Idempotent quota consumption ledger across outbound messages, inbound webhook traffic, and API events."
      >
        <div className="-mx-5 -mb-5">
          <DataTable
            rows={usageHistory}
            columns={usageColumns}
            getRowId={(r) => r.id}
            ariaLabel="Usage history ledger"
            emptyState={
              <EmptyState
                title="No usage events recorded yet"
                description="Messaging and API quota events appear here as workspace activity runs."
              />
            }
          />
        </div>
        {usageTotalPages > 1 ? (
          <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Page {usagePage} of {usageTotalPages}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={usagePage <= 1}
                onClick={() => setUsagePage((p) => Math.max(1, p - 1))}
                className="h-7 text-xs"
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={usagePage >= usageTotalPages}
                onClick={() =>
                  setUsagePage((p) => Math.min(usageTotalPages, p + 1))
                }
                className="h-7 text-xs"
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </SettingsSectionCard>

      {/* Invoice Details Drawer */}
      <SideDrawer
        open={Boolean(activeInvoice)}
        onOpenChange={(open) => {
          if (!open) setActiveInvoice(null);
        }}
        title={activeInvoice?.invoiceNumber ?? "Invoice Details"}
        subtitle={activeInvoice?.billingPeriod}
      >
        {activeInvoice ? (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge
                label={activeInvoice.status}
                tone={activeInvoice.status === "PAID" ? "success" : "warning"}
                withDot
              />
              <span className="text-base font-semibold tabular-nums text-foreground">
                {activeInvoice.currency} {activeInvoice.amount.toFixed(2)}
              </span>
            </div>
            <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Legal Name</span>
                <span className="font-medium">
                  {activeInvoice.legalNameSnapshot ?? "—"}
                </span>
              </div>
              {activeInvoice.gstinSnapshot ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">GSTIN</span>
                  <span className="font-mono font-medium">
                    {activeInvoice.gstinSnapshot}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="tabular-nums">
                  {activeInvoice.currency} {activeInvoice.subtotal.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {activeInvoice.taxLabel} ({activeInvoice.taxRatePercent}%)
                </span>
                <span className="tabular-nums">
                  {activeInvoice.currency} {activeInvoice.taxAmount.toFixed(2)}
                </span>
              </div>
              {activeInvoice.transactionRef ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Transaction Ref</span>
                  <span className="font-mono text-[11px]">
                    {activeInvoice.transactionRef}
                  </span>
                </div>
              ) : null}
            </div>
            {activeInvoice.canDownload ? (
              <Button
                type="button"
                size="sm"
                className="w-full gap-1.5"
                onClick={() => downloadInvoice(activeInvoice.id)}
              >
                <Download className="h-3.5 w-3.5" />
                Download Verified Tax Invoice
              </Button>
            ) : null}
          </div>
        ) : null}
      </SideDrawer>

      {/* Subscription History Drawer */}
      <SideDrawer
        open={historyDrawerOpen}
        onOpenChange={setHistoryDrawerOpen}
        title="Subscription Status History"
        subtitle="Audit trail of plan transitions and billing lifecycle events."
      >
        <div className="space-y-2 text-xs">
          {(subscription?.history ?? []).length === 0 ? (
            <p className="text-muted-foreground">No subscription transitions yet.</p>
          ) : (
            (subscription?.history ?? []).map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg border border-border bg-background/60 p-3 space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">
                    {entry.fromPlanCode ? `${entry.fromPlanCode} → ` : ""}
                    {entry.toPlanCode ?? subscription?.plan.code}
                  </span>
                  <StatusBadge
                    label={entry.toStatus}
                    tone={subscriptionStatusTone(entry.toStatus)}
                    withDot={false}
                  />
                </div>
                {entry.reason ? (
                  <p className="text-muted-foreground">{entry.reason}</p>
                ) : null}
                <p className="text-[10.5px] text-tertiary">
                  {new Date(entry.createdAt).toLocaleString()}
                </p>
              </div>
            ))
          )}
        </div>
      </SideDrawer>

      {/* Meta WhatsApp Pricing Guidance */}
      <SettingsSectionCard
        title="Meta WhatsApp Conversation Pricing Reference"
        description="Official Meta Cloud API conversation charges are billed directly by Meta unless bundled."
        headerRight={<Info className="h-4 w-4 text-primary" />}
      >
        <div className="space-y-2.5 text-xs leading-relaxed text-muted-foreground">
          <p>
            Official WhatsApp Business messaging fees are determined by Meta&apos;s
            rate card (Marketing, Utility, Authentication, Service) and recipient
            country code. Verify Meta&apos;s rate schedule before launching high-volume
            campaigns.
          </p>
          <Button type="button" variant="outline" size="sm" asChild>
            <a
              href="https://developers.facebook.com/docs/whatsapp/pricing"
              target="_blank"
              rel="noopener noreferrer"
            >
              Official Meta WhatsApp Pricing Docs
              <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
            </a>
          </Button>
        </div>
      </SettingsSectionCard>
    </SettingsLayout>
  );
}
