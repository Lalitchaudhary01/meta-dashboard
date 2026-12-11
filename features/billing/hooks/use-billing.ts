"use client";

import { useCallback, useEffect, useState } from "react";

import { cancelSubscriptionAction } from "../actions/cancel-subscription.action";
import { createCheckoutSessionAction } from "../actions/create-checkout-session.action";
import { downloadInvoiceAction } from "../actions/download-invoice.action";
import { downgradeSubscriptionAction } from "../actions/downgrade-subscription.action";
import { getBillingHistoryAction } from "../actions/get-billing-history.action";
import { getBillingProfileAction } from "../actions/get-billing-profile.action";
import { getInvoicesAction } from "../actions/get-invoices.action";
import { getPlansAction } from "../actions/get-plans.action";
import { getSubscriptionAction } from "../actions/get-subscription.action";
import { getUsageHistoryAction } from "../actions/get-usage-history.action";
import { getUsageLimitsAction } from "../actions/get-usage-limits.action";
import { getUsageSummaryAction } from "../actions/get-usage-summary.action";
import { resumeSubscriptionAction } from "../actions/resume-subscription.action";
import { updateBillingProfileAction } from "../actions/update-billing-profile.action";
import { updateUsageAlertsAction } from "../actions/update-usage-alerts.action";
import { upgradeSubscriptionAction } from "../actions/upgrade-subscription.action";
import type {
  BillingInfoFormValues,
  CancelSubscriptionInput,
  ChangePlanInput,
  CreateCheckoutSessionInput,
  UsageAlertsFormValues,
} from "../schemas/billing.schema";
import type {
  BillingInvoiceDTO,
  BillingProfileDTO,
  OrganizationSubscriptionDTO,
  PaymentTransactionDTO,
  SubscriptionPlanDTO,
  UsageHistoryRowDTO,
  UsageSummaryDTO,
} from "../types/billing.types";

export function useBilling() {
  const [subscription, setSubscription] =
    useState<OrganizationSubscriptionDTO | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlanDTO[]>([]);
  const [providerStatus, setProviderStatus] = useState<{
    configured: boolean;
    provider: string | null;
    error: string | null;
  }>({ configured: false, provider: null, error: null });
  const [usageSummary, setUsageSummary] = useState<UsageSummaryDTO | null>(
    null
  );
  const [alerts, setAlerts] = useState<UsageAlertsFormValues>({
    monthlyMessageThreshold: 1000,
    warningPercent: 80,
    emailAlerts: true,
    inAppAlerts: true,
  });
  const [profile, setProfile] = useState<BillingProfileDTO | null>(null);
  const [transactions, setTransactions] = useState<PaymentTransactionDTO[]>([]);
  const [txPage, setTxPage] = useState(1);
  const [txTotalPages, setTxTotalPages] = useState(1);
  const [invoices, setInvoices] = useState<BillingInvoiceDTO[]>([]);
  const [invPage, setInvPage] = useState(1);
  const [invTotalPages, setInvTotalPages] = useState(1);
  const [usageHistory, setUsageHistory] = useState<UsageHistoryRowDTO[]>([]);
  const [usagePage, setUsagePage] = useState(1);
  const [usageTotalPages, setUsageTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    Promise.all([
      getSubscriptionAction({}),
      getPlansAction({}),
      getUsageSummaryAction({}),
      getUsageLimitsAction({}),
      getBillingProfileAction({}),
      getBillingHistoryAction({ page: txPage, pageSize: 10 }),
      getInvoicesAction({ page: invPage, pageSize: 10 }),
      getUsageHistoryAction({ page: usagePage, pageSize: 15 }),
    ])
      .then(
        ([
          subRes,
          plansRes,
          usageRes,
          limitsRes,
          profRes,
          txRes,
          invRes,
          uHistRes,
        ]) => {
          if (!active) return;

          if (subRes.success && subRes.data) {
            setSubscription(subRes.data);
            setError(null);
          } else {
            setError(subRes.error ?? "Unable to load billing data.");
          }

          if (plansRes.success && plansRes.data) {
            setPlans(plansRes.data.plans);
            setProviderStatus(plansRes.data.providerStatus);
          }
          if (usageRes.success && usageRes.data) {
            setUsageSummary(usageRes.data);
          }
          if (limitsRes.success && limitsRes.data) {
            setAlerts(limitsRes.data.alerts);
          }
          if (profRes.success && profRes.data) {
            setProfile(profRes.data);
          }
          if (txRes.success && txRes.data) {
            setTransactions(txRes.data.items);
            setTxTotalPages(txRes.data.totalPages);
          }
          if (invRes.success && invRes.data) {
            setInvoices(invRes.data.items);
            setInvTotalPages(invRes.data.totalPages);
          }
          if (uHistRes.success && uHistRes.data) {
            setUsageHistory(uHistRes.data.items);
            setUsageTotalPages(uHistRes.data.totalPages);
          }
          setLoading(false);
        }
      )
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load billing portal."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [txPage, invPage, usagePage, nonce]);

  const createCheckout = useCallback(
    async (input: CreateCheckoutSessionInput) => {
      const res = await createCheckoutSessionAction(input);
      if (res.success) refresh();
      return res;
    },
    [refresh]
  );

  const upgradePlan = useCallback(
    async (input: ChangePlanInput) => {
      const res = await upgradeSubscriptionAction(input);
      if (res.success) refresh();
      return res;
    },
    [refresh]
  );

  const downgradePlan = useCallback(
    async (input: ChangePlanInput) => {
      const res = await downgradeSubscriptionAction(input);
      if (res.success) refresh();
      return res;
    },
    [refresh]
  );

  const cancelSubscription = useCallback(
    async (input: CancelSubscriptionInput) => {
      const res = await cancelSubscriptionAction(input);
      if (res.success) refresh();
      return res;
    },
    [refresh]
  );

  const resumeSubscription = useCallback(async () => {
    const res = await resumeSubscriptionAction({});
    if (res.success) refresh();
    return res;
  }, [refresh]);

  const saveProfile = useCallback(
    async (input: BillingInfoFormValues) => {
      const res = await updateBillingProfileAction(input);
      if (res.success) refresh();
      return res;
    },
    [refresh]
  );

  const saveAlerts = useCallback(
    async (input: UsageAlertsFormValues) => {
      const res = await updateUsageAlertsAction(input);
      if (res.success) refresh();
      return res;
    },
    [refresh]
  );

  const downloadInvoice = useCallback(async (invoiceId: string) => {
    const res = await downloadInvoiceAction({ invoiceId });
    if (res.success && res.data && typeof window !== "undefined") {
      const blob = new Blob([res.data.html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = res.data.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
    return res;
  }, []);

  return {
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
    createCheckout,
    upgradePlan,
    downgradePlan,
    cancelSubscription,
    resumeSubscription,
    saveProfile,
    saveAlerts,
    downloadInvoice,
  };
}
