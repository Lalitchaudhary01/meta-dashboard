"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  Lock,
  MessageSquare,
  ShieldCheck,
  User,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  acceptInvitationAction,
  rejectInvitationAction,
} from "../actions/organization.action";
import type { InvitationPreview } from "../types/organization.types";

interface InviteLandingViewProps {
  token: string;
  preview: InvitationPreview | null;
  signedInEmail: string | null;
}

export function InviteLandingView({
  token,
  preview,
  signedInEmail,
}: InviteLandingViewProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [existingPassword, setExistingPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [declined, setDeclined] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!preview) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Card className="w-full max-w-md border border-border bg-card p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2.5 text-danger">
            <XCircle className="h-5 w-5" />
            <h1 className="text-base font-semibold text-foreground">
              Invalid invitation link
            </h1>
          </div>
          <p className="mb-4 text-xs text-muted-foreground">
            This invitation link could not be found or is no longer valid.
          </p>
          <Button asChild variant="outline" className="w-full">
            <Link href="/login">Return to Sign In</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const emailMatchesSignedIn =
    signedInEmail &&
    signedInEmail.toLowerCase() === preview.invitedEmail.toLowerCase();

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setLoading(true);
    try {
      const payload = preview.userExists
        ? {
            token,
            ...(emailMatchesSignedIn
              ? {}
              : { existingAccountPassword: existingPassword }),
          }
        : {
            token,
            name,
            password,
          };

      const res = await acceptInvitationAction(payload);
      if (!res.success) {
        setError(res.error ?? "Failed to accept invitation.");
        setFieldErrors(res.fieldErrors ?? {});
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await rejectInvitationAction({ token });
      if (!res.success) {
        setError(res.error ?? "Failed to decline invitation.");
        return;
      }
      setDeclined(true);
    } finally {
      setLoading(false);
    }
  };

  const isActionable = preview.status === "PENDING" && !declined;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md border border-border bg-card p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-foreground">
              Join {preview.organizationName}
            </h1>
            <p className="text-xs text-muted-foreground">
              ConnectFlow Organization Invitation
            </p>
          </div>
        </div>

        <div className="mb-5 space-y-2 rounded-lg border border-border bg-muted/30 p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Invited Email</span>
            <span className="font-medium text-foreground">
              {preview.invitedEmail}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Assigned Role</span>
            <Badge variant="outline" className="gap-1">
              <ShieldCheck className="h-3 w-3 text-primary" />
              {preview.roleName}
            </Badge>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Department</span>
            <span className="text-foreground">{preview.department}</span>
          </div>
          {preview.message ? (
            <p className="border-t border-border pt-2 text-[11px] italic text-muted-foreground">
              &ldquo;{preview.message}&rdquo;
            </p>
          ) : null}
        </div>

        {declined ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2.5 text-xs text-foreground">
              <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
              <span>You declined this organization invitation.</span>
            </div>
            <Button asChild variant="outline" className="w-full">
              <Link href="/login">Go to Sign In</Link>
            </Button>
          </div>
        ) : !isActionable ? (
          <div className="space-y-4">
            <div className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
              This invitation is {preview.status.toLowerCase()} and can no
              longer be accepted.
            </div>
            <Button asChild variant="outline" className="w-full">
              <Link href="/login">Go to Sign In</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleAccept} className="space-y-4">
            {error ? (
              <div className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
                {error}
              </div>
            ) : null}

            {signedInEmail && !emailMatchesSignedIn ? (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                You are currently signed in as {signedInEmail}. Sign out first to
                accept as {preview.invitedEmail}.
              </div>
            ) : preview.userExists ? (
              emailMatchesSignedIn ? (
                <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  <Building2 className="h-4 w-4 shrink-0" />
                  <span>
                    Signed in as <strong>{signedInEmail}</strong>. Accept to
                    join immediately.
                  </span>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label
                    htmlFor="invite-existing-password"
                    className="text-xs font-medium text-foreground"
                  >
                    Account Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="invite-existing-password"
                      type="password"
                      required
                      value={existingPassword}
                      onChange={(e) => setExistingPassword(e.target.value)}
                      placeholder="Confirm your ConnectFlow password"
                      className="pl-8"
                    />
                  </div>
                </div>
              )
            ) : (
              <>
                <div className="space-y-1.5">
                  <label
                    htmlFor="invite-name"
                    className="text-xs font-medium text-foreground"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="invite-name"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your full name"
                      className="pl-8"
                    />
                  </div>
                  {fieldErrors.name?.[0] ? (
                    <p className="text-xs text-danger">{fieldErrors.name[0]}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="invite-password"
                    className="text-xs font-medium text-foreground"
                  >
                    Create Password (min 10 chars, upper, lower, number)
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="invite-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="pl-8"
                    />
                  </div>
                  {fieldErrors.password?.[0] ? (
                    <p className="text-xs text-danger">
                      {fieldErrors.password[0]}
                    </p>
                  ) : null}
                </div>
              </>
            )}

            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                disabled={loading}
                onClick={handleReject}
              >
                Decline
              </Button>
              <Button
                type="submit"
                className="flex-1"
                disabled={
                  loading || Boolean(signedInEmail && !emailMatchesSignedIn)
                }
              >
                {loading ? "Processing..." : "Accept & Join"}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}

