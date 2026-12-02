"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit3 } from "lucide-react";
import { useForm } from "react-hook-form";

import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  billingInfoSchema,
  type BillingInfoFormValues,
} from "../schemas/billing.schema";
import type { BillingInfoSettings } from "@/types/settings";

interface BillingInformationProps {
  billingInfo: BillingInfoSettings;
  onSave: (next: BillingInfoSettings) => void;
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
  } = useForm<BillingInfoFormValues>({
    resolver: zodResolver(billingInfoSchema),
    values: billingInfo,
  });

  const handleCancel = () => {
    reset(billingInfo);
    setEditing(false);
  };

  const onSubmit = (values: BillingInfoFormValues) => {
    onSave(values);
    reset(values);
    setEditing(false);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <SettingsSectionCard
        title="Billing Information"
        description="Contact and tax profile details (no payment method stored)."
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
                Edit Billing Information
              </Button>
            ) : null}
          </div>
        }
        footer={
          editing ? (
            <>
              <span className="text-[11px] text-muted-foreground">
                Changes save to local demo preferences only.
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
          <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
            <div>
              <span className="text-[11px] text-muted-foreground">
                Billing Contact
              </span>
              <p className="font-medium text-foreground">
                {billingInfo.billingContact}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                Billing Email
              </span>
              <p className="font-medium text-foreground">
                {billingInfo.billingEmail}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                Business Name
              </span>
              <p className="font-medium text-foreground">
                {billingInfo.businessName}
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
            <div className="sm:col-span-2">
              <span className="text-[11px] text-muted-foreground">
                Billing Address
              </span>
              <p className="font-medium text-foreground">
                {billingInfo.billingAddress}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                Business Name
              </label>
              <Input {...register("businessName")} />
              {errors.businessName ? (
                <p className="text-xs text-danger">
                  {errors.businessName.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-medium text-foreground">
                Billing Address
              </label>
              <Input {...register("billingAddress")} />
              {errors.billingAddress ? (
                <p className="text-xs text-danger">
                  {errors.billingAddress.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Country
              </label>
              <Select {...register("country")}>
                <option value="United States">United States</option>
                <option value="Canada">Canada</option>
                <option value="United Kingdom">United Kingdom</option>
                <option value="Germany">Germany</option>
                <option value="India">India</option>
                <option value="Singapore">Singapore</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Currency
              </label>
              <Select {...register("currency")}>
                <option value="USD ($)">USD ($)</option>
                <option value="EUR (€)">EUR (€)</option>
                <option value="GBP (£)">GBP (£)</option>
                <option value="INR (₹)">INR (₹)</option>
              </Select>
            </div>
          </div>
        )}
      </SettingsSectionCard>
    </form>
  );
}

