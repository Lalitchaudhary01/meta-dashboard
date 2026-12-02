"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Info,
  KeyRound,
  QrCode,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { useForm } from "react-hook-form";

import { FormModal } from "@/components/shared/form-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import {
  twoFactorCodeSchema,
  type TwoFactorCodeFormValues,
} from "../schemas/security.schema";

interface TwoFactorSetupProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: (recoveryCodesCount: number) => void;
}

const DEMO_RECOVERY_CODES = [
  "CF-DEMO-481A",
  "CF-DEMO-902C",
  "CF-DEMO-371F",
  "CF-DEMO-619E",
  "CF-DEMO-844B",
  "CF-DEMO-250D",
] as const;

const WIZARD_STEPS = [
  { id: 1, label: "Protect" },
  { id: 2, label: "Method" },
  { id: 3, label: "Demo QR" },
  { id: 4, label: "Verify" },
  { id: 5, label: "Recovery" },
] as const;

function TwoFactorWizardInner({
  onClose,
  onComplete,
}: {
  onClose: () => void;
  onComplete: (recoveryCodesCount: number) => void;
}) {
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [copiedCodes, setCopiedCodes] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<TwoFactorCodeFormValues>({
    resolver: zodResolver(twoFactorCodeSchema),
    defaultValues: { code: "482910" },
  });

  const handleVerifyStep = handleSubmit(() => {
    setStep(5);
  });

  const handleCopyRecovery = async () => {
    try {
      await navigator.clipboard.writeText(DEMO_RECOVERY_CODES.join("\n"));
      setCopiedCodes(true);
      toast({
        title: "Copied sample recovery codes",
        tone: "success",
      });
    } catch {
      toast({
        title: "Copy manually",
        description: "Select the demo recovery codes shown above.",
        tone: "info",
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Stepper */}
      <div className="grid grid-cols-5 gap-1.5 rounded-lg border border-border bg-muted/30 p-2">
        {WIZARD_STEPS.map((item) => {
          const active = item.id === step;
          const done = item.id < step;
          return (
            <div
              key={item.id}
              className={cn(
                "flex flex-col items-center gap-1 rounded-md py-1.5 text-center",
                active && "bg-card shadow-xs"
              )}
            >
              <span
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-semibold",
                  active && "border-primary bg-primary text-primary-foreground",
                  done && "border-primary/40 bg-primary/10 text-primary",
                  !active && !done && "border-border text-muted-foreground"
                )}
              >
                {item.id}
              </span>
              <span className="hidden text-[10px] font-medium sm:block">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Honest Demo Notice */}
      <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-800 dark:text-amber-300">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Demo Preview Flow: This wizard simulates 2FA setup UX locally. Real
          two-factor enforcement requires backend TOTP validation.
        </span>
      </div>

      {step === 1 ? (
        <div className="space-y-3 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <span>Add an Extra Layer of Workspace Protection</span>
          </div>
          <p className="leading-relaxed text-muted-foreground">
            Two-factor authentication helps prevent unauthorized access to
            customer WhatsApp conversations, campaign broadcasts, and developer
            webhook configuration even if a password is compromised.
          </p>
          <ul className="space-y-1.5 rounded-lg border border-border bg-card p-3 text-[11px] text-muted-foreground">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
              Protects Admin RBAC &amp; API credential changes
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
              Generates single-use emergency recovery codes
            </li>
          </ul>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="space-y-3 text-xs">
          <p className="font-semibold text-foreground">
            Select Verification Method
          </p>
          <div className="flex items-start gap-3 rounded-lg border border-primary/50 bg-primary/[0.04] p-3.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Smartphone className="h-4 w-4" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-foreground">
                  Authenticator App (TOTP)
                </p>
                <Badge variant="success">Recommended</Badge>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Use 1Password, Google Authenticator, or Authy to generate
                time-based 6-digit verification codes.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="space-y-4 text-xs">
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 p-5 text-center">
            <div className="flex h-28 w-28 items-center justify-center rounded-lg border border-border bg-card">
              <QrCode className="h-16 w-16 text-foreground" />
            </div>
            <p className="mt-3 font-semibold text-foreground">
              Demo QR Setup Placeholder
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Visual mock only — do not register this demo key in a live
              authenticator app.
            </p>
            <div className="mt-3 rounded border border-border bg-card px-3 py-1.5 font-mono text-[11px] text-foreground">
              DEMO-TOTP-JBSW-Y3DP-EHPK
            </div>
          </div>
        </div>
      ) : null}

      {step === 4 ? (
        <form
          id="two-factor-verify-form"
          onSubmit={handleVerifyStep}
          className="space-y-3 text-xs"
        >
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <KeyRound className="h-4 w-4 text-primary" />
            <span>Enter 6-Digit Demo Verification Code</span>
          </div>
          <p className="text-muted-foreground">
            Enter any 6 digits (e.g.{" "}
            <span className="font-mono text-foreground">482910</span>) to
            simulate authenticator verification.
          </p>
          <Input
            maxLength={6}
            className="font-mono text-center text-base tracking-[0.35em]"
            placeholder="482910"
            {...register("code")}
          />
          {errors.code ? (
            <p className="text-xs text-danger">{errors.code.message}</p>
          ) : null}
        </form>
      ) : null}

      {step === 5 ? (
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-foreground">
              Sample Recovery Codes (Demo Only)
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyRecovery}
            >
              {copiedCodes ? (
                <Check className="mr-1 h-3.5 w-3.5 text-primary" />
              ) : (
                <Copy className="mr-1 h-3.5 w-3.5" />
              )}
              {copiedCodes ? "Copied" : "Copy Codes"}
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/30 p-3 font-mono text-[11px]">
            {DEMO_RECOVERY_CODES.map((code) => (
              <div
                key={code}
                className="rounded border border-border bg-card px-2.5 py-1.5 text-center text-foreground"
              >
                {code}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            In production, each backup code can be redeemed once when your
            authenticator device is unavailable.
          </p>
        </div>
      ) : null}

      {/* Footer Actions */}
      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={step === 1 ? onClose : () => setStep((s) => s - 1)}
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          {step === 1 ? "Cancel" : "Back"}
        </Button>

        {step < 4 ? (
          <Button type="button" onClick={() => setStep((s) => s + 1)}>
            Continue
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        ) : step === 4 ? (
          <Button type="submit" form="two-factor-verify-form">
            Verify Code
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        ) : (
          <Button
            type="button"
            onClick={() => {
              onComplete(DEMO_RECOVERY_CODES.length);
              onClose();
            }}
          >
            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
            Complete Demo Setup
          </Button>
        )}
      </div>
    </div>
  );
}

export function TwoFactorSetup({
  open,
  onOpenChange,
  onComplete,
}: TwoFactorSetupProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title="Two-Factor Authentication Setup"
      description="Step-by-step authenticator setup preview (Demo Mode)."
      maxWidthClass="max-w-lg"
    >
      {open ? (
        <TwoFactorWizardInner
          onClose={() => onOpenChange(false)}
          onComplete={onComplete}
        />
      ) : null}
    </FormModal>
  );
}

