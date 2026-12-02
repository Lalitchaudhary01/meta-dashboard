"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  KeyRound,
  Phone,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";

import { FormModal } from "@/components/shared/form-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/types/api";
import {
  whatsappSetupSchema,
  type WhatsAppSetupValues,
} from "../schemas/whatsapp-account.schema";
import { cn } from "@/lib/utils";

interface WhatsAppSetupWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  webhookCallbackUrl?: string;
  onComplete: (payload: {
    portfolioId: string;
    wabaId: string;
    businessName: string;
    countryCode: string;
    phoneNumber: string;
    displayName: string;
    phoneNumberId: string;
    accessToken?: string;
    validateOnCreate: boolean;
  }) => Promise<ActionResult<{ id: string; status: string; error?: string }>>;
}

const STEPS = [
  { id: 1, title: "Business Portfolio", icon: Building2 },
  { id: 2, title: "WhatsApp Account", icon: ShieldCheck },
  { id: 3, title: "Phone Number", icon: Phone },
  { id: 4, title: "API Config", icon: KeyRound },
  { id: 5, title: "Summary", icon: CheckCircle2 },
] as const;

function WizardInner({
  webhookCallbackUrl,
  onClose,
  onComplete,
}: {
  webhookCallbackUrl?: string;
  onClose: () => void;
  onComplete: WhatsAppSetupWizardProps["onComplete"];
}) {
  const [step, setStep] = useState(1);
  const [accessToken, setAccessToken] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    control,
    trigger,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<WhatsAppSetupValues>({
    resolver: zodResolver(whatsappSetupSchema),
    defaultValues: {
      portfolioId: "",
      wabaId: "",
      businessName: "",
      countryCode: "+91",
      phoneNumber: "",
      displayName: "",
      phoneNumberId: "",
    },
  });

  const watched = useWatch({ control });

  const goNext = async () => {
    setServerError(null);
    let valid = true;
    if (step === 1) {
      valid = await trigger(["portfolioId", "businessName"]);
    } else if (step === 2) {
      valid = await trigger(["wabaId"]);
    } else if (step === 3) {
      valid = await trigger([
        "countryCode",
        "phoneNumber",
        "displayName",
        "phoneNumberId",
      ]);
    }
    if (!valid) return;
    setStep((s) => Math.min(5, s + 1));
  };

  const onSubmit = async (values: WhatsAppSetupValues) => {
    setServerError(null);
    const res = await onComplete({
      portfolioId: values.portfolioId.trim(),
      wabaId: values.wabaId.trim(),
      businessName: values.businessName.trim(),
      countryCode: values.countryCode.trim(),
      phoneNumber: values.phoneNumber.trim(),
      displayName: values.displayName.trim(),
      phoneNumberId: values.phoneNumberId.trim(),
      accessToken: accessToken.trim() || undefined,
      validateOnCreate: true,
    });
    if (!res.success) {
      setServerError(res.error ?? "Could not save WhatsApp account.");
      return;
    }
    onClose();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {serverError ? (
        <div className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {serverError}
        </div>
      ) : null}

      {/* Stepper */}
      <div className="grid grid-cols-5 gap-1.5 rounded-lg border border-border bg-muted/30 p-2">
        {STEPS.map((item) => {
          const Icon = item.icon;
          const active = item.id === step;
          const completed = item.id < step;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id <= step) setStep(item.id);
              }}
              className={cn(
                "flex flex-col items-center gap-1 rounded-md px-2 py-1.5 text-center transition-colors",
                active
                  ? "bg-primary/10 text-primary"
                  : completed
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-muted-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden text-[10px] font-medium sm:inline">
                {item.title}
              </span>
            </button>
          );
        })}
      </div>

      {step === 1 ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Meta Business Portfolio ID
            </label>
            <Input
              placeholder="e.g. 102938475610293"
              {...register("portfolioId")}
            />
            {errors.portfolioId ? (
              <p className="text-xs text-danger">{errors.portfolioId.message}</p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Business Name
            </label>
            <Input
              placeholder="e.g. Acme Commerce Inc."
              {...register("businessName")}
            />
            {errors.businessName ? (
              <p className="text-xs text-danger">{errors.businessName.message}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              WhatsApp Business Account (WABA) ID
            </label>
            <Input placeholder="e.g. 112233445566778" {...register("wabaId")} />
            {errors.wabaId ? (
              <p className="text-xs text-danger">{errors.wabaId.message}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Code</label>
              <Input placeholder="+91" {...register("countryCode")} />
              {errors.countryCode ? (
                <p className="text-xs text-danger">
                  {errors.countryCode.message}
                </p>
              ) : null}
            </div>
            <div className="col-span-2 space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Phone Number
              </label>
              <Input placeholder="9876543210" {...register("phoneNumber")} />
              {errors.phoneNumber ? (
                <p className="text-xs text-danger">
                  {errors.phoneNumber.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Verified Display Name
              </label>
              <Input placeholder="Acme Support" {...register("displayName")} />
              {errors.displayName ? (
                <p className="text-xs text-danger">
                  {errors.displayName.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Meta Phone Number ID
              </label>
              <Input
                placeholder="e.g. 998877665544332"
                {...register("phoneNumberId")}
              />
              {errors.phoneNumberId ? (
                <p className="text-xs text-danger">
                  {errors.phoneNumberId.message}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {step === 4 ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Meta System User Access Token (optional for now)
            </label>
            <Input
              type="password"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="Leave blank if using WHATSAPP_ACCESS_TOKEN or add later"
            />
            <p className="text-[11px] text-muted-foreground">
              Tokens are encrypted with AES-256-GCM at rest and never sent back
              to browsers. If omitted, status remains NOT_CONFIGURED until
              credentials are provided.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-foreground">
                Meta Webhook Callback URL
              </span>
              <Badge variant="outline" className="text-[10px]">
                Endpoint
              </Badge>
            </div>
            <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
              {webhookCallbackUrl ?? "/api/webhooks/whatsapp"}
            </p>
          </div>
        </div>
      ) : null}

      {step === 5 ? (
        <div className="space-y-3 rounded-lg border border-border bg-card p-4 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Smartphone className="h-4 w-4 text-primary" />
            <span>Account Configuration Summary</span>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <span className="text-[11px] text-muted-foreground">
                Business Name
              </span>
              <p className="font-medium text-foreground">
                {watched.businessName}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                Display Name
              </span>
              <p className="font-medium text-foreground">
                {watched.displayName}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                Phone Number
              </span>
              <p className="font-medium text-foreground">
                {watched.countryCode} {watched.phoneNumber}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">WABA ID</span>
              <p className="font-mono text-[11px] text-foreground">
                {watched.wabaId}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={step === 1 ? onClose : () => setStep((s) => s - 1)}
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          {step === 1 ? "Cancel" : "Back"}
        </Button>

        {step < 5 ? (
          <Button type="button" onClick={() => void goNext()}>
            Continue
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        ) : (
          <Button type="submit" disabled={isSubmitting}>
            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
            {isSubmitting ? "Saving & Validating..." : "Save Account"}
          </Button>
        )}
      </div>
    </form>
  );
}

export function WhatsAppSetupWizard({
  open,
  onOpenChange,
  webhookCallbackUrl,
  onComplete,
}: WhatsAppSetupWizardProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title="Connect WhatsApp Business Account"
      description="Register your Meta WABA, Phone Number ID, and optional System User access token."
      maxWidthClass="max-w-2xl"
    >
      {open ? (
        <WizardInner
          webhookCallbackUrl={webhookCallbackUrl}
          onClose={() => onOpenChange(false)}
          onComplete={onComplete}
        />
      ) : null}
    </FormModal>
  );
}
