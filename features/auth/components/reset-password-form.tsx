"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Lock, MessageSquare } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { resetPasswordAction } from "../actions/auth.action";

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [completed, setCompleted] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setLoading(true);
    try {
      const result = await resetPasswordAction({
        token,
        password,
        confirmPassword,
      });
      if (!result.success) {
        setError(result.error ?? "Could not reset password.");
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      setCompleted(true);
      setTimeout(() => {
        router.push("/login");
      }, 1500);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md border border-border bg-card p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-foreground">
              Choose a new password
            </h1>
            <p className="text-xs text-muted-foreground">
              All active ConnectFlow sessions will be signed out on completion
            </p>
          </div>
        </div>

        {!token ? (
          <div className="space-y-4">
            <div className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
              Missing password reset token. Please request a new reset link.
            </div>
            <Button asChild variant="outline" className="w-full">
              <Link href="/forgot-password">Request reset link</Link>
            </Button>
          </div>
        ) : completed ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Your password has been updated and all prior sessions were
                revoked. Redirecting to sign in...
              </span>
            </div>
            <Button asChild className="w-full">
              <Link href="/login">Continue to Sign In</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? (
              <div className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
                {error}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label
                htmlFor="reset-password"
                className="text-xs font-medium text-foreground"
              >
                New Password (min 10 chars, upper, lower, number)
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="reset-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="pl-8"
                />
              </div>
              {fieldErrors.password?.[0] ? (
                <p className="text-xs text-danger">{fieldErrors.password[0]}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reset-confirm"
                className="text-xs font-medium text-foreground"
              >
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="reset-confirm"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="pl-8"
                />
              </div>
              {fieldErrors.confirmPassword?.[0] ? (
                <p className="text-xs text-danger">
                  {fieldErrors.confirmPassword[0]}
                </p>
              ) : null}
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Updating password..." : "Update Password"}
            </Button>
          </form>
        )}

        <div className="mt-5 border-t border-border pt-4 text-center text-xs text-muted-foreground">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to sign in</span>
          </Link>
        </div>
      </Card>
    </div>
  );
}

