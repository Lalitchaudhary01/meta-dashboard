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
import { whatsappSetupSchema, type WhatsAppSetupValues } from "../schemas/whatsapp-account.schema";
import { cn } from "@/lib/utils";
import type { WhatsAppBusinessAccount } from "@/types/admin";

interface WhatsAppSetupWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: (
    account: Omit<WhatsAppBusinessAccount, "id" | "recentEvents">
  ) => void;
}

const STEPS = [
  { id: 1, title: "Business Portfolio", icon: Building2 },
  { id: 2, title: "WhatsApp Account", icon: ShieldCheck },
  { id: 3, title: "Phone Number", icon: Phone },
  { id: 4, title: "API Config", icon: KeyRound },
  { id: 5, title: "Summary", icon: CheckCircle2 },
] as const;

function WizardInner({
  onClose,
  onComplete,
}: {
  onClose: () => void;
  onComplete: (
    account: Omit<WhatsAppBusinessAccount, "id" | "recentEvents">
  ) => void;
}) {
  const [step, setStep] = useState(1);
  const [maskedToken, setMaskedToken] = useState("EAAdemo••••••••••••SandboxOnly");

  const {
    register,
    control,
    trigger,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<WhatsAppSetupValues>({
    resolver: zodResolver(whatsappSetupSchema),
    defaultValues: {
      portfolioId: "demo_bp_7749120",
      wabaId: "demo_waba_8820419",
      businessName: "Acme Commerce Studio",
      countryCode: "+1",
      phoneNumber: "555 014 8920",
      displayName: "Acme Support",
      phoneNumberId: "demo_pnid_6610293",
    },
  });

  const watched = useWatch({ control });

  const goNext = async () => {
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

  const onSubmit = (values: WhatsAppSetupValues) => {
    const formattedPhone = `${values.countryCode.trim()} ${values.phoneNumber.trim()}`;
    onComplete({
      businessName: values.businessName.trim(),
      portfolioId: values.portfolioId.trim(),
      wabaId: values.wabaId.trim(),
      phoneNumber: formattedPhone,
      phoneNumberId: values.phoneNumberId.trim(),
      displayName: values.displayName.trim(),
      qualityRating: "High (Green)",
      accountStatus: "Sandbox",
      messagingLimit: "1,000 / 24h (Demo Tier)",
      connectionStatus: "Connected",
      lastSynced: "Just now (Demo)",
      templateSyncStatus: "Synced local demo templates",
      webhookStatus: "Simulated callback verified",
      apiHealth: "Demo Mode — local sandbox active",
    });
    onClose();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {/* Stepper */}
      <div className="grid grid-cols-5 gap-1.5 rounded-lg border border-border bg-muted/30 p-2">
        {STEPS.map((item) => {
          const Icon = item.icon;
          const active = item.id === step;
          const completed = item.id < step;
          return (
            <div
              key={item.id}
              className={cn(
                "flex flex-col items-center gap-1 rounded-md px-1.5 py-2 text-center transition-colors",
                active && "bg-card shadow-xs",
                completed && "text-primary",
                !active && !completed && "text-muted-foreground"
              )}
            >
              <div
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-full border text-[11px]",
                  active && "border-primary bg-primary text-primary-foreground",
                  completed && "border-primary/40 bg-primary/10 text-primary",
                  !active && !completed && "border-border bg-background"
                )}
              >
                <Icon className="h-3 w-3" />
              </div>
              <span className="hidden text-[10px] font-medium sm:block">
                {item.title}
              </span>
            </div>
          );
        })}
      </div>

      {/* Honest Demo Notice */}
      <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
        Demo Onboarding Preview: Values entered below simulate Meta Embedded
        Signup locally. No real Meta OAuth exchange or live Graph API calls
        are executed.
      </div>

      {step === 1 ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Meta Business Portfolio ID (Demo)
            </label>
            <Input
              placeholder="e.g. demo_bp_7749120"
              {...register("portfolioId")}
            />
            {errors.portfolioId ? (
              <p className="text-xs text-danger">
                {errors.portfolioId.message}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Legal / Workspace Business Name
            </label>
            <Input
              placeholder="e.g. Acme Commerce Studio"
              {...register("businessName")}
            />
            {errors.businessName ? (
              <p className="text-xs text-danger">
                {errors.businessName.message}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              WhatsApp Business Account (WABA) ID (Demo)
            </label>
            <Input
              placeholder="e.g. demo_waba_8820419"
              {...register("wabaId")}
            />
            {errors.wabaId ? (
              <p className="text-xs text-danger">{errors.wabaId.message}</p>
            ) : null}
          </div>
          <div className="rounded-lg border border-border bg-card p-3 text-xs text-muted-foreground">
            In production, this ID binds your ConnectFlow workspace to an
            approved WhatsApp Business Account portfolio in Meta Business
            Manager.
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Country Code
              </label>
              <Input placeholder="+1" {...register("countryCode")} />
              {errors.countryCode ? (
                <p className="text-xs text-danger">
                  {errors.countryCode.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-medium text-foreground">
                Phone Number
              </label>
              <Input placeholder="555 014 8920" {...register("phoneNumber")} />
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
                Phone Number ID (Demo)
              </label>
              <Input
                placeholder="demo_pnid_6610293"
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
              System User Access Token (Masked Demo Placeholder)
            </label>
            <Input
              type="password"
              value={maskedToken}
              onChange={(e) => setMaskedToken(e.target.value)}
              placeholder="Masked placeholder only"
            />
            <p className="text-[11px] text-muted-foreground">
              Demo tokens are masked and never persisted to browser storage.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-foreground">
                Webhook Callback Verification
              </span>
              <Badge variant="outline" className="text-[10px]">
                Demo Endpoint
              </Badge>
            </div>
            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
              https://api.connectflow.demo/webhooks/meta-cloud
            </p>
          </div>
        </div>
      ) : null}

      {step === 5 ? (
        <div className="space-y-3 rounded-lg border border-border bg-card p-4 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Smartphone className="h-4 w-4 text-primary" />
            <span>Demo Account Configuration Summary</span>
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
              <span className="text-[11px] text-muted-foreground">
                WABA ID
              </span>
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
          onClick={step === 1 ? onClose : () => setStep((s) => s - 1)}
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          {step === 1 ? "Cancel" : "Back"}
        </Button>

        {step < 5 ? (
          <Button type="button" onClick={goNext}>
            Continue
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        ) : (
          <Button type="submit" disabled={isSubmitting}>
            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
            Save Demo Connection
          </Button>
        )}
      </div>
    </form>
  );
}

export function WhatsAppSetupWizard({
  open,
  onOpenChange,
  onComplete,
}: WhatsAppSetupWizardProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title="Connect WhatsApp Business Account"
      description="5-step Meta Cloud API onboarding wizard (Demo Mode simulation)."
      maxWidthClass="max-w-2xl"
    >
      {open ? (
        <WizardInner
          onClose={() => onOpenChange(false)}
          onComplete={onComplete}
        />
      ) : null}
    </FormModal>
  );
}

