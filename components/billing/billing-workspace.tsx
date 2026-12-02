"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { BellRing, ExternalLink, Info } from "lucide-react";
import { Controller, useForm } from "react-hook-form";

import { BillingInformation } from "@/components/billing/billing-information";
import { CategoryBreakdown } from "@/components/billing/category-breakdown";
import { InvoiceTable } from "@/components/billing/invoice-table";
import { UsageChart } from "@/components/billing/usage-chart";
import { UsageHistory } from "@/components/billing/usage-history";
import { UsageOverview } from "@/components/billing/usage-overview";
import {
  SettingsLayout,
  SettingsSectionCard,
} from "@/components/settings/settings-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { BILLING_DAILY_TREND } from "@/config/settings-demo-data";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import { usageAlertsSchema, type UsageAlertsFormValues } from "@/schemas/settings";
import type { UsageAlertsConfig } from "@/types/settings";

function UsageAlertsCard({
  alerts,
  onSave,
}: {
  alerts: UsageAlertsConfig;
  onSave: (next: UsageAlertsConfig) => void;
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
      onSubmit={handleSubmit((vals) => {
        onSave(vals);
        reset(vals);
      })}
    >
      <SettingsSectionCard
        title="Usage Alerts"
        description="Configure demo threshold alerts to monitor projected monthly messaging volume."
        headerRight={
          <div className="flex items-center gap-2">
            {isDirty ? (
              <Badge variant="warning">Unsaved changes</Badge>
            ) : null}
            <BellRing className="h-4 w-4 text-muted-foreground" />
          </div>
        }
        footer={
          <>
            <span className="text-[11px] text-muted-foreground">
              Warnings appear immediately in the Usage Overview above when
              thresholds are met.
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
                    <p className="font-medium text-foreground">
                      In-App Alerts
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Display threshold warning banner in Billing.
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
  const { usageHistory, billingInfo, sampleInvoices, usageAlerts } =
    useCrmState();
  const { toast } = useToast();

  return (
    <SettingsLayout
      title="Billing & Usage"
      description="Monitor messaging consumption, usage estimates and billing information."
      maxWidthClass="max-w-5xl"
    >
      <UsageOverview usageHistory={usageHistory} alerts={usageAlerts} />

      <UsageChart data={BILLING_DAILY_TREND} />

      <CategoryBreakdown usageHistory={usageHistory} />

      <UsageHistory rows={usageHistory} />

      <UsageAlertsCard
        key={JSON.stringify(usageAlerts)}
        alerts={usageAlerts}
        onSave={(next) => {
          crmActions.updateUsageAlerts(next);
          toast({
            title: "Usage alerts updated",
            description: `Configured demo threshold at ${next.warningPercent}% of ${next.monthlyMessageThreshold.toLocaleString()} messages.`,
            tone: "success",
          });
        }}
      />

      <BillingInformation
        key={JSON.stringify(billingInfo)}
        billingInfo={billingInfo}
        onSave={(next) => {
          crmActions.updateBillingInfo(next);
          toast({
            title: "Billing information saved",
            description: "Updated billing contact and tax details in demo state.",
            tone: "success",
          });
        }}
      />

      <InvoiceTable invoices={sampleInvoices} />

      {/* Meta WhatsApp Pricing Information */}
      <SettingsSectionCard
        title="WhatsApp Pricing Information"
        description="Reference guidance on how Meta prices WhatsApp Business Platform conversations."
        headerRight={<Info className="h-4 w-4 text-primary" />}
      >
        <div className="space-y-3 text-xs leading-relaxed text-muted-foreground">
          <p>
            Official WhatsApp Business messaging charges depend on Meta&apos;s
            applicable pricing model, message template category (Marketing,
            Utility, Authentication, or Service), and the recipient&apos;s
            country code.
          </p>
          <p>
            Because Meta updates rate cards periodically by region and volume
            tier, ConnectFlow does not hardcode live rate tables in demo mode.
            Always verify exact per-message rates directly in Meta&apos;s
            official pricing reference before running production campaigns.
          </p>
          <div className="pt-1">
            <Button type="button" variant="outline" size="sm" asChild>
              <a
                href="https://developers.facebook.com/docs/whatsapp/pricing"
                target="_blank"
                rel="noopener noreferrer"
              >
                Official Meta WhatsApp Pricing Documentation
                <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
              </a>
            </Button>
          </div>
        </div>
      </SettingsSectionCard>
    </SettingsLayout>
  );
}

