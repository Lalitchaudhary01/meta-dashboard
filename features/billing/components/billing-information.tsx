"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit3 } from "lucide-react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  billingInfoSchema,
  type BillingInfoFormValues,
} from "../schemas/billing.schema";
import type { BillingProfileDTO } from "../types/billing.types";

interface BillingInformationProps {
  billingInfo: BillingProfileDTO;
  onSave: (next: BillingInfoFormValues) => Promise<void> | void;
}

export function BillingInformation({
  billingInfo,
  onSave,
}: BillingInformationProps) {
  const [editing, setEditing] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<z.input<typeof billingInfoSchema>, unknown, BillingInfoFormValues>({
    resolver: zodResolver(billingInfoSchema),
    values: {
      billingContact: billingInfo.billingContact,
      billingEmail: billingInfo.billingEmail,
      businessName: billingInfo.businessName,
      legalName: billingInfo.legalName,
      gstin: billingInfo.gstin,
      billingAddress: billingInfo.billingAddress || "",
      city: billingInfo.city,
      state: billingInfo.state,
      country: billingInfo.country,
      postalCode: billingInfo.postalCode,
      pinCode: billingInfo.pinCode,
      currency: billingInfo.currency,
      taxRatePercent: billingInfo.taxRatePercent,
    },
  });

  const handleCancel = () => {
    reset();
    setEditing(false);
  };

  const onSubmit = async (values: BillingInfoFormValues) => {
    await onSave(values);
    reset(values);
    setEditing(false);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <SettingsSectionCard
        title="Billing & GST Profile"
        description="Legal entity details, GSTIN, state/PIN code, and configurable tax rate applied to invoices."
        headerRight={
          <div className="flex items-center gap-2">
            {editing && isDirty ? (
              <Badge variant="warning">Unsaved changes</Badge>
            ) : null}
            {!editing ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditing(true)}
              >
                <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                Edit Billing Profile
              </Button>
            ) : null}
          </div>
        }
        footer={
          editing ? (
            <>
              <span className="text-[11px] text-muted-foreground">
                Applied to future verified invoices generated after confirmed payments.
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCancel}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isSubmitting}>
                  Save Changes
                </Button>
              </div>
            </>
          ) : undefined
        }
      >
        {!editing ? (
          <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <span className="text-[11px] text-muted-foreground">
                Legal Business Name
              </span>
              <p className="font-medium text-foreground">
                {billingInfo.legalName || billingInfo.businessName || "—"}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">GSTIN</span>
              <p className="font-mono font-medium text-foreground">
                {billingInfo.gstin || "Not provided"}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                Tax Rate (%)
              </span>
              <p className="font-medium text-foreground tabular-nums">
                {billingInfo.taxRatePercent}%
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                Billing Contact
              </span>
              <p className="font-medium text-foreground">
                {billingInfo.billingContact || "—"}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                Billing Email
              </span>
              <p className="font-medium text-foreground">
                {billingInfo.billingEmail || "—"}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                Country &amp; Currency
              </span>
              <p className="font-medium text-foreground">
                {billingInfo.country} · {billingInfo.currency}
              </p>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <span className="text-[11px] text-muted-foreground">
                Billing Address
              </span>
              <p className="font-medium text-foreground">
                {[
                  billingInfo.billingAddress,
                  billingInfo.city,
                  billingInfo.state,
                  billingInfo.pinCode || billingInfo.postalCode,
                ]
                  .filter(Boolean)
                  .join(", ") || "Not specified"}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Business Display Name
              </label>
              <Input {...register("businessName")} />
              {errors.businessName ? (
                <p className="text-xs text-danger">
                  {errors.businessName.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Legal Business Name
              </label>
              <Input
                placeholder="Registered legal name for tax invoices"
                {...register("legalName")}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                GSTIN (India, optional)
              </label>
              <Input
                placeholder="27ABCDE1234F1Z5"
                {...register("gstin")}
              />
              {errors.gstin ? (
                <p className="text-xs text-danger">{errors.gstin.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Tax / GST Rate (%)
              </label>
              <Input
                type="number"
                step="0.5"
                {...register("taxRatePercent", { valueAsNumber: true })}
              />
              {errors.taxRatePercent ? (
                <p className="text-xs text-danger">
                  {errors.taxRatePercent.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Billing Contact
              </label>
              <Input {...register("billingContact")} />
              {errors.billingContact ? (
                <p className="text-xs text-danger">
                  {errors.billingContact.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Billing Email
              </label>
              <Input type="email" {...register("billingEmail")} />
              {errors.billingEmail ? (
                <p className="text-xs text-danger">
                  {errors.billingEmail.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-medium text-foreground">
                Street Address
              </label>
              <Input {...register("billingAddress")} />
              {errors.billingAddress ? (
                <p className="text-xs text-danger">
                  {errors.billingAddress.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">State</label>
              <Input placeholder="Maharashtra, Karnataka..." {...register("state")} />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                PIN / Postal Code
              </label>
              <Input placeholder="400001" {...register("pinCode")} />
              {errors.pinCode ? (
                <p className="text-xs text-danger">{errors.pinCode.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Country
              </label>
              <Select {...register("country")}>
                <option value="India">India</option>
                <option value="United States">United States</option>
                <option value="United Kingdom">United Kingdom</option>
                <option value="Singapore">Singapore</option>
                <option value="Canada">Canada</option>
                <option value="Germany">Germany</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Currency
              </label>
              <Select {...register("currency")}>
                <option value="INR (₹)">INR (₹)</option>
                <option value="USD ($)">USD ($)</option>
                <option value="EUR (€)">EUR (€)</option>
                <option value="GBP (£)">GBP (£)</option>
              </Select>
            </div>
          </div>
        )}
      </SettingsSectionCard>
    </form>
  );
}
