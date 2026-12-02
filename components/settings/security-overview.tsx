"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowUpRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";

import { SettingsSectionCard } from "@/components/settings/settings-layout";
import { TwoFactorSetup } from "@/components/settings/two-factor-setup";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { FormModal } from "@/components/shared/form-modal";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { changePasswordAction } from "@/action/security.action";
import { crmActions, isCrmDatabaseBacked } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import {
  changePasswordSchema,
  updateEmailSchema,
  type ChangePasswordFormValues,
  type UpdateEmailFormValues,
} from "@/schemas/settings";
import { evaluatePasswordStrength } from "@/services/settings.service";
import type {
  DeveloperApiKey,
  WhatsAppBusinessAccount,
} from "@/types/admin";
import type { SecurityState } from "@/types/settings";

interface SecurityOverviewProps {
  security: SecurityState;
  apiKeys: readonly DeveloperApiKey[];
  whatsappAccounts: readonly WhatsAppBusinessAccount[];
}

function UpdateEmailInner({
  currentEmail,
  onClose,
  onSave,
}: {
  currentEmail: string;
  onClose: () => void;
  onSave: (email: string) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<UpdateEmailFormValues>({
    resolver: zodResolver(updateEmailSchema),
    defaultValues: { email: currentEmail },
  });

  return (
    <form
      onSubmit={handleSubmit((vals) => {
        onSave(vals.email.trim());
        onClose();
      })}
      className="space-y-4"
    >
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-foreground">
          New Account Email (Demo)
        </label>
        <Input type="email" {...register("email")} />
        {errors.email ? (
          <p className="text-xs text-danger">{errors.email.message}</p>
        ) : null}
        <p className="text-[11px] text-muted-foreground">
          Simulated UI update — no verification email will be dispatched.
        </p>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          Update Email
        </Button>
      </div>
    </form>
  );
}

export function SecurityOverview({
  security,
  apiKeys,
  whatsappAccounts,
}: SecurityOverviewProps) {
  const { toast } = useToast();
  const [twoFactorOpen, setTwoFactorOpen] = useState(false);
  const [disableTwoFactorConfirm, setDisableTwoFactorConfirm] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [showApiGuide, setShowApiGuide] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const watchedNewPassword = useWatch({ control, name: "newPassword" }) ?? "";
  const strength = evaluatePasswordStrength(watchedNewPassword);

  const activeApiKeyCount = apiKeys.filter((k) => k.status === "Active").length;
  const connectedWhatsappCount = whatsappAccounts.filter(
    (a) => a.connectionStatus === "Connected"
  ).length;

  const onSubmitPassword = async (values: ChangePasswordFormValues) => {
    if (isCrmDatabaseBacked()) {
      const res = await changePasswordAction(values);
      if (!res.success) {
        toast({
          title: "Password change failed",
          description: res.error ?? "Unable to update password.",
          tone: "danger",
        });
        return;
      }
    }
    crmActions.changeDemoPassword();
    reset({
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    });
    toast({
      title: isCrmDatabaseBacked() ? "Password updated" : "Demo password updated",
      description:
        "Validated password complexity and logged rotation in Security Activity.",
      tone: "success",
    });
  };

  return (
    <div className="space-y-6">
      {/* A. Authentication Settings */}
      <SettingsSectionCard
        title="Authentication Settings"
        description="Account login identity, two-factor preview status, and login verification."
        headerRight={
          <StatusBadge
            label={
              security.twoFactorEnabled
                ? "2FA Preview Active"
                : "2FA Not Configured"
            }
            tone={security.twoFactorEnabled ? "success" : "warning"}
            withDot
          />
        }
      >
        <div className="space-y-4">
          <div className="divide-y divide-border rounded-lg border border-border">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
              <div>
                <p className="font-medium text-foreground">Email Address</p>
                <p className="text-muted-foreground">{security.accountEmail}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEmailModalOpen(true)}
              >
                <Mail className="mr-1.5 h-3.5 w-3.5" />
                Update Email (Demo)
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
              <div>
                <p className="font-medium text-foreground">
                  Password Last Updated
                </p>
                <p className="text-muted-foreground">
                  {security.passwordLastUpdated}
                </p>
              </div>
              <Badge variant="outline">Managed Below</Badge>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
              <div>
                <p className="font-medium text-foreground">
                  Two-Factor Authentication (Demo Flow)
                </p>
                <p className="text-muted-foreground">
                  {security.twoFactorEnabled
                    ? `${security.twoFactorMethod} · ${security.recoveryCodesRemaining} sample codes`
                    : "Not yet configured — run demo wizard to preview."}
                </p>
              </div>
              {security.twoFactorEnabled ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-danger hover:text-danger"
                  onClick={() => setDisableTwoFactorConfirm(true)}
                >
                  Disable 2FA
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setTwoFactorOpen(true)}
                >
                  <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                  Enable 2FA
                </Button>
              )}
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 p-3.5 text-xs hover:bg-muted/20">
              <div>
                <p className="font-medium text-foreground">
                  Login Verification Alerts
                </p>
                <p className="text-muted-foreground">
                  Require confirmation notice when signing in from an
                  unrecognized device or IP.
                </p>
              </div>
              <Checkbox
                checked={security.loginVerificationEnabled}
                onCheckedChange={(next) => {
                  crmActions.toggleLoginVerification(next);
                  toast({
                    title: next
                      ? "Login verification enabled"
                      : "Login verification disabled",
                    tone: "info",
                  });
                }}
                ariaLabel="Toggle login verification"
              />
            </label>
          </div>
        </div>
      </SettingsSectionCard>

      {/* E. Password & Account Protection */}
      <form onSubmit={handleSubmit(onSubmitPassword)}>
        <SettingsSectionCard
          title="Password & Account Protection"
          description="Validate strong password policy rules and review account recovery settings."
          headerRight={<Lock className="h-4 w-4 text-muted-foreground" />}
          footer={
            <>
              <span className="text-[11px] text-muted-foreground">
                Recovery backup email: {security.recoveryEmail}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!isDirty}
                  onClick={() => reset()}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={!isDirty || isSubmitting}
                >
                  Change Password (Demo)
                </Button>
              </div>
            </>
          }
        >
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  Current Password
                </label>
                <Input
                  type="password"
                  placeholder="Enter current demo password"
                  {...register("currentPassword")}
                />
                {errors.currentPassword ? (
                  <p className="text-xs text-danger">
                    {errors.currentPassword.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  New Password
                </label>
                <Input
                  type="password"
                  placeholder="Min 10 characters with mixed case & numbers"
                  {...register("newPassword")}
                />
                {errors.newPassword ? (
                  <p className="text-xs text-danger">
                    {errors.newPassword.message}
                  </p>
                ) : null}

                {/* Password Strength Meter */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground">
                      Password Strength
                    </span>
                    <span className="font-medium text-foreground">
                      {strength.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((bar) => (
                      <div
                        key={bar}
                        className={cn(
                          "h-1.5 rounded-full transition-colors",
                          strength.score >= bar
                            ? strength.score <= 1
                              ? "bg-danger"
                              : strength.score === 2
                                ? "bg-amber-500"
                                : "bg-primary"
                            : "bg-muted"
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">
                  Confirm New Password
                </label>
                <Input
                  type="password"
                  placeholder="Re-enter new password"
                  {...register("confirmPassword")}
                />
                {errors.confirmPassword ? (
                  <p className="text-xs text-danger">
                    {errors.confirmPassword.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4 text-xs">
              <p className="font-semibold text-foreground">
                Security Recommendations
              </p>
              <ul className="space-y-2 text-[11px] text-muted-foreground">
                {[
                  {
                    met: strength.hasMinLength,
                    text: "Use at least 10 characters",
                  },
                  {
                    met: strength.hasUppercase && strength.hasLowercase,
                    text: "Mix uppercase and lowercase characters",
                  },
                  {
                    met: strength.hasNumber,
                    text: "Include at least one numeric digit",
                  },
                  {
                    met: strength.hasSymbol,
                    text: "Add a special symbol for Strong rating",
                  },
                ].map((rule) => (
                  <li key={rule.text} className="flex items-center gap-2">
                    <CheckCircle2
                      className={cn(
                        "h-3.5 w-3.5 shrink-0",
                        rule.met ? "text-primary" : "text-muted-foreground/50"
                      )}
                    />
                    <span
                      className={cn(rule.met && "font-medium text-foreground")}
                    >
                      {rule.text}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="border-t border-border pt-2.5 text-[11px] text-muted-foreground">
                <strong className="text-foreground">Account Recovery: </strong>
                Verified recovery contacts will receive reset tokens when
                authentication backend launches in Phase 2.
              </div>
            </div>
          </div>
        </SettingsSectionCard>
      </form>

      {/* F. API Security */}
      <SettingsSectionCard
        title="API Security"
        description="Overview of workspace API credential hygiene, token status, and webhook verification."
        headerRight={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowApiGuide((prev) => !prev)}
            >
              {showApiGuide ? "Hide Security Guide" : "API Security Guide"}
            </Button>
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href="/dashboard/developers">
                Manage API Keys
                <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
              </Link>
            </Button>
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href="/dashboard/activity">Security Logs</Link>
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg border border-border p-3 text-xs">
              <span className="text-[11px] text-muted-foreground">
                API Credential Protection
              </span>
              <p className="mt-1 font-medium text-foreground">
                Masked Prefixes Only
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                No plaintext secrets persisted
              </p>
            </div>

            <div className="rounded-lg border border-border p-3 text-xs">
              <span className="text-[11px] text-muted-foreground">
                WhatsApp Access Token
              </span>
              <p className="mt-1 font-medium text-foreground">
                {connectedWhatsappCount > 0
                  ? `${connectedWhatsappCount} Demo Sandbox Connected`
                  : "Not Connected (Demo Mode)"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Token Expiry: Demo / Non-expiring mock
              </p>
            </div>

            <div className="rounded-lg border border-border p-3 text-xs">
              <span className="text-[11px] text-muted-foreground">
                Webhook Signature Verification
              </span>
              <p className="mt-1 font-medium text-foreground">
                HMAC-SHA256 Header Contract
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Last Rotation: {security.lastCredentialRotation} ·{" "}
                {activeApiKeyCount} Active Key(s)
              </p>
            </div>
          </div>

          {showApiGuide ? (
            <div className="rounded-lg border border-border bg-muted/30 p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <KeyRound className="h-3.5 w-3.5 text-primary" />
                <span>API Security Best Practices</span>
              </div>
              <ul className="mt-2 list-inside list-disc space-y-1 text-[11px] text-muted-foreground">
                <li>
                  Store Meta System User tokens and ConnectFlow keys strictly in
                  server environment secrets — never embed them in client-side
                  bundles.
                </li>
                <li>
                  Rotate scoped API keys every 90 days and revoke unused keys in
                  API &amp; Webhooks.
                </li>
                <li>
                  Always verify{" "}
                  <code className="font-mono">X-ConnectFlow-Signature-256</code>{" "}
                  with constant-time comparison on webhook endpoints.
                </li>
              </ul>
            </div>
          ) : null}
        </div>
      </SettingsSectionCard>

      <TwoFactorSetup
        open={twoFactorOpen}
        onOpenChange={setTwoFactorOpen}
        onComplete={(count) => {
          crmActions.enableDemoTwoFactor(count);
          toast({
            title: "2FA demo preview enabled",
            description:
              "Completed simulated TOTP setup. Real enforcement requires backend auth.",
            tone: "success",
          });
        }}
      />

      <ConfirmationDialog
        open={disableTwoFactorConfirm}
        onOpenChange={setDisableTwoFactorConfirm}
        title="Disable Two-Factor Authentication"
        description="Disable the 2FA preview configuration on your demo account? You can run the setup wizard again anytime."
        confirmLabel="Disable 2FA"
        destructive
        onConfirm={() => {
          crmActions.disableDemoTwoFactor();
          setDisableTwoFactorConfirm(false);
          toast({
            title: "2FA preview disabled",
            tone: "info",
          });
        }}
      />

      <FormModal
        open={emailModalOpen}
        onOpenChange={setEmailModalOpen}
        title="Update Account Email"
        description="Simulate updating the primary workspace account email."
        maxWidthClass="max-w-md"
      >
        {emailModalOpen ? (
          <UpdateEmailInner
            currentEmail={security.accountEmail}
            onClose={() => setEmailModalOpen(false)}
            onSave={(email) => {
              crmActions.updateSecurityAccountEmail(email);
              toast({
                title: "Account email updated (Demo)",
                description: `Updated display email to ${email}.`,
                tone: "success",
              });
            }}
          />
        ) : null}
      </FormModal>

      {!security.twoFactorEnabled ? (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            Recommendation: Preview the 5-step Two-Factor Authentication wizard
            above to harden workspace admin access.
          </span>
        </div>
      ) : null}
    </div>
  );
}

