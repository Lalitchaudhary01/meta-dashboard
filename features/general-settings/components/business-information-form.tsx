"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  businessInfoSchema,
  type BusinessInfoFormValues,
} from "../schemas/settings.schema";
import type { BusinessInfoSettings } from "@/types/settings";

interface BusinessInformationFormProps {
  business: BusinessInfoSettings;
  onSave: (next: BusinessInfoSettings) => Promise<void> | void;
}

const TIMEZONES = [
  "America/Los_Angeles",
  "America/New_York",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Australia/Sydney",
] as const;

const COUNTRIES = [
  "United States",
  "Canada",
  "United Kingdom",
  "Germany",
  "India",
  "Singapore",
  "Australia",
] as const;

export function BusinessInformationForm({
  business,
  onSave,
}: BusinessInformationFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<BusinessInfoFormValues>({
    resolver: zodResolver(businessInfoSchema),
    values: business,
  });

  const onSubmit = (values: BusinessInfoFormValues) => {
    onSave(values);
    reset(values);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <SettingsSectionCard
        title="Business Information"
        description="Registered business location and primary operating timezone."
        headerRight={
          isDirty ? <Badge variant="warning">Unsaved changes</Badge> : null
        }
        footer={
          <>
            <span className="text-[11px] text-muted-foreground">
              {isDirty
                ? "Business address or regional defaults modified."
                : "Business information saved."}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!isDirty}
                onClick={() => reset(business)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!isDirty || isSubmitting}
              >
                Save Changes
              </Button>
            </div>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="biz-address"
              className="text-xs font-medium text-foreground"
            >
              Business Address
            </label>
            <Input id="biz-address" {...register("address")} />
            {errors.address ? (
              <p className="text-xs text-danger">{errors.address.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="biz-country"
              className="text-xs font-medium text-foreground"
            >
              Country
            </label>
            <Select id="biz-country" {...register("country")}>
              {COUNTRIES.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
            </Select>
            {errors.country ? (
              <p className="text-xs text-danger">{errors.country.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="biz-state"
              className="text-xs font-medium text-foreground"
            >
              State / Province
            </label>
            <Input id="biz-state" {...register("state")} />
            {errors.state ? (
              <p className="text-xs text-danger">{errors.state.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="biz-city"
              className="text-xs font-medium text-foreground"
            >
              City
            </label>
            <Input id="biz-city" {...register("city")} />
            {errors.city ? (
              <p className="text-xs text-danger">{errors.city.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="biz-postal"
              className="text-xs font-medium text-foreground"
            >
              Postal Code
            </label>
            <Input id="biz-postal" {...register("postalCode")} />
            {errors.postalCode ? (
              <p className="text-xs text-danger">{errors.postalCode.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="biz-timezone"
              className="text-xs font-medium text-foreground"
            >
              Business Timezone
            </label>
            <Select id="biz-timezone" {...register("timezone")}>
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="biz-code"
              className="text-xs font-medium text-foreground"
            >
              Default Country Code
            </label>
            <Input id="biz-code" {...register("defaultCountryCode")} />
            {errors.defaultCountryCode ? (
              <p className="text-xs text-danger">
                {errors.defaultCountryCode.message}
              </p>
            ) : null}
          </div>
        </div>
      </SettingsSectionCard>
    </form>
  );
}

