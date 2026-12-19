"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Info,
  Loader2,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Terminal,
} from "lucide-react";

import { WhatsAppAccountDrawer } from "./whatsapp-account-drawer";
import { WhatsAppSetupWizard } from "./whatsapp-setup-wizard";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCrmState } from "@/lib/crm-store";
import { isAdminRoleName } from "@/lib/permissions/rbac";
import { useToast } from "@/providers/toast-provider";
import { useWorkspaceSession } from "@/providers/workspace-session-provider";
import { connectTestWhatsAppAccountAction } from "../actions/connect-test-account.action";
import { createWhatsAppAccountAction } from "../actions/create-whatsapp-account.action";
import { deleteWhatsAppAccountAction } from "../actions/delete-whatsapp-account.action";
import { getWhatsAppAccountsAction } from "../actions/get-whatsapp-accounts.action";
import { updateWhatsAppAccountAction } from "../actions/update-whatsapp-account.action";
import { validateWhatsAppAccountAction } from "../actions/validate-whatsapp-account.action";
import type {
  WhatsAppAccountWithRuntime,
  WhatsAppEnvironmentSummary,
  WhatsAppRuntimeBadge,
} from "../types/whatsapp-account.types";

function runtimeBadgeTone(
  status: WhatsAppRuntimeBadge
): "success" | "warning" | "danger" | "neutral" {
  switch (status) {
    case "CONNECTED":
      return "success";
    case "NOT_CONFIGURED":
      return "warning";
    case "ERROR":
      return "danger";
    case "DISCONNECTED":
      return "neutral";
  }
}

export function WhatsAppAccountsWorkspace() {
  const router = useRouter();
  const { whatsappAccounts: bootstrapAccounts } = useCrmState();
  const { toast } = useToast();
  const session = useWorkspaceSession();
  const isAdmin = isAdminRoleName(session.user?.roleName ?? "");

  const [wizardOpen, setWizardOpen] = useState(false);
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<WhatsAppAccountWithRuntime[]>(() =>
    bootstrapAccounts.map((a) => ({
      ...a,
      hasEncryptedCredential: a.connectionStatus === "Connected",
      runtimeStatus:
        a.connectionStatus === "Connected"
          ? "CONNECTED"
          : a.connectionStatus === "Disconnected"
            ? "DISCONNECTED"
            : a.connectionStatus === "Requires Attention"
              ? "ERROR"
              : "NOT_CONFIGURED",
    }))
  );
  const [envSummary, setEnvSummary] = useState<WhatsAppEnvironmentSummary | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [connectingTestEnv, setConnectingTestEnv] = useState(false);
  const [testConnectFeedback, setTestConnectFeedback] = useState<{
    tone: "success" | "warning" | "danger";
    message: string;
  } | null>(null);

  const [manualTestOpen, setManualTestOpen] = useState(false);
  const [testRecipient, setTestRecipient] = useState("");
  const [testType, setTestType] = useState<"template" | "text">("template");
  const [testTemplateName, setTestTemplateName] = useState("hello_world");
  const [testLanguageCode, setTestLanguageCode] = useState("en_US");
  const [testMessageBody, setTestMessageBody] = useState(
    "Hello! ArthoVista WhatsApp test message."
  );
  const [testRecipientConfirmed, setTestRecipientConfirmed] = useState(false);
  const [sendingManualTest, setSendingManualTest] = useState(false);
  const [manualTestResult, setManualTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getWhatsAppAccountsAction();
      if (res.success && res.data) {
        setAccounts(res.data.accounts);
        setEnvSummary(res.data.environment);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getWhatsAppAccountsAction().then((res) => {
      if (!cancelled && res.success && res.data) {
        setAccounts(res.data.accounts);
        setEnvSummary(res.data.environment);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeAccount = useMemo(
    () => accounts.find((item) => item.id === activeAccountId) ?? null,
    [accounts, activeAccountId]
  );

  const kpis = useMemo(() => {
    const connected = accounts.filter(
      (a) => a.runtimeStatus === "CONNECTED"
    ).length;
    const notConfiguredOrError = accounts.filter(
      (a) =>
        a.runtimeStatus === "NOT_CONFIGURED" || a.runtimeStatus === "ERROR"
    ).length;
    const verifiedNumbers = accounts.filter(
      (a) => a.phoneNumber && a.phoneNumber !== "Not assigned"
    ).length;
    return {
      total: accounts.length,
      connected,
      notConfiguredOrError,
      verifiedNumbers,
    };
  }, [accounts]);

  const handleValidateAccount = async (accountId: string) => {
    const res = await validateWhatsAppAccountAction({ id: accountId });
    if (!res.success || !res.data) {
      toast({
        title: "Validation request failed",
        description: res.error ?? "Permission denied or database error.",
        tone: "danger",
      });
      return;
    }

    if (res.data.valid) {
      toast({
        title: "CONNECTED",
        description: "Verified phone number & WABA metadata with Meta Cloud API.",
        tone: "success",
      });
    } else if (res.data.status === "NOT_CONFIGURED") {
      toast({
        title: "NOT_CONFIGURED",
        description: res.data.error ?? "Missing Meta Cloud API credentials.",
        tone: "warning",
      });
    } else {
      toast({
        title: "Validation error",
        description: res.data.error ?? "Meta Cloud API returned an error.",
        tone: "danger",
      });
    }

    await loadAccounts();
    router.refresh();
  };

  const handleConnectConfiguredTestAccount = async () => {
    setConnectingTestEnv(true);
    setTestConnectFeedback(null);
    try {
      const res = await connectTestWhatsAppAccountAction();
      if (!res.success || !res.data) {
        const message =
          res.error ??
          "Failed to connect configured .env Meta WhatsApp test account.";
        setTestConnectFeedback({ tone: "danger", message });
        toast({
          title: "Test Account Connection Failed",
          description: message,
          tone: "danger",
        });
        return;
      }

      setActiveAccountId(res.data.id);
      if (res.data.status === "CONNECTED") {
        const desc = res.data.alreadyRegistered
          ? `Test WABA ${res.data.wabaId} (${res.data.displayPhoneNumber}) was already registered and re-verified.`
          : `Connected test WABA ${res.data.wabaId} (${res.data.displayPhoneNumber}) with encrypted credentials.`;
        setTestConnectFeedback({ tone: "success", message: desc });
        toast({
          title: res.data.alreadyRegistered
            ? "Test Account Verified"
            : "Configured .env Test Account Connected",
          description: desc,
          tone: "success",
        });
      } else {
        const desc =
          res.data.error ?? `Test account status: ${res.data.status}.`;
        setTestConnectFeedback({ tone: "warning", message: desc });
        toast({
          title: `Test Account (${res.data.status})`,
          description: desc,
          tone: "warning",
        });
      }

      await loadAccounts();
      router.refresh();
    } finally {
      setConnectingTestEnv(false);
    }
  };

  const handleSendManualTestMessage = async () => {
    const cleanedTo = testRecipient.trim().replace(/[\s()-]/g, "");
    const digitsOnly = cleanedTo.startsWith("+")
      ? cleanedTo.slice(1)
      : cleanedTo;

    if (!/^[1-9]\d{9,14}$/.test(digitsOnly)) {
      setManualTestResult({
        ok: false,
        message:
          "Enter a valid international recipient number (10–15 digits with country code, e.g. 918445646300).",
      });
      return;
    }

    if (!testRecipientConfirmed) {
      setManualTestResult({
        ok: false,
        message: "Please confirm the recipient is verified in Meta test settings.",
      });
      return;
    }

    setSendingManualTest(true);
    setManualTestResult(null);
    try {
      const response = await fetch("/api/whatsapp/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          testType === "template"
            ? {
                to: digitsOnly,
                type: "template",
                templateName: testTemplateName.trim() || "hello_world",
                languageCode: testLanguageCode.trim() || "en_US",
              }
            : {
                to: digitsOnly,
                type: "text",
                message: testMessageBody.trim(),
              }
        ),
      });

      const data = (await response.json()) as {
        messages?: Array<{ id?: string }>;
        error?: string | { message?: string };
      };

      if (!response.ok) {
        const errMsg =
          typeof data.error === "string"
            ? data.error
            : data.error?.message ?? "Failed to send manual test message.";
        setManualTestResult({ ok: false, message: errMsg });
        toast({
          title: "Manual Test Failed",
          description: errMsg,
          tone: "danger",
        });
        return;
      }

      const wamid = data.messages?.[0]?.id;
      const okMsg = wamid
        ? `Dispatched cleanly to Meta Cloud API (wamid: ${wamid}).`
        : "Dispatched cleanly to Meta Cloud API.";
      setManualTestResult({ ok: true, message: okMsg });
      setTestRecipientConfirmed(false);
      toast({
        title: "Manual Test Dispatched",
        description: okMsg,
        tone: "success",
      });
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Network error calling test API.";
      setManualTestResult({ ok: false, message: errMsg });
      toast({
        title: "Manual Test Error",
        description: errMsg,
        tone: "danger",
      });
    } finally {
      setSendingManualTest(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="WhatsApp Accounts"
        description="Connect and manage your WhatsApp Business Cloud API numbers."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => void loadAccounts()}
            >
              <RefreshCw
                className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh Status
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!envSummary?.isConfigured && accounts.length === 0}
              onClick={() => {
                setManualTestResult(null);
                setTestRecipientConfirmed(false);
                setManualTestOpen(true);
              }}
            >
              <Send className="mr-1.5 h-3.5 w-3.5" />
              Send Test Message
            </Button>
            <Button type="button" size="sm" onClick={() => setWizardOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Connect WhatsApp
            </Button>
          </>
        }
      />

      {/* Runtime Environment Configuration Banner */}
      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Info className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold text-foreground">
                  Meta WhatsApp Cloud API Runtime
                </p>
                <StatusBadge
                  label={
                    envSummary?.isConfigured ? "CONFIGURED" : "NOT_CONFIGURED"
                  }
                  tone={envSummary?.isConfigured ? "success" : "warning"}
                  withDot
                />
                <Badge variant="outline" className="text-[10px]">
                  {envSummary?.redisConfigured
                    ? "Redis Queue Ready"
                    : "Queue Not Configured (Direct Dispatch Mode)"}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {envSummary && !envSummary.isConfigured
                  ? `Missing server variables: ${envSummary.missingVariables.join(", ") || "WHATSAPP_API_VERSION, WHATSAPP_ACCESS_TOKEN, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN"}. Add credentials in .env or configure encrypted per-account tokens below.`
                  : `Graph API ${envSummary?.apiVersion ?? "configured"} · Webhook callback: ${envSummary?.webhookCallbackUrl ?? "/api/webhooks/whatsapp"}`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <Button
                type="button"
                size="sm"
                disabled={connectingTestEnv || !envSummary?.isConfigured}
                onClick={() => void handleConnectConfiguredTestAccount()}
                className="shrink-0 gap-1.5"
              >
                {connectingTestEnv ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Terminal className="h-3.5 w-3.5" />
                )}
                <span>
                  {connectingTestEnv
                    ? "Connecting..."
                    : "Connect Configured .env Test Account"}
                </span>
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => setWizardOpen(true)}
            >
              Launch Setup Wizard
            </Button>
          </div>
        </div>
        {testConnectFeedback ? (
          <div
            className={`rounded-lg border px-3 py-2 text-xs ${
              testConnectFeedback.tone === "success"
                ? "border-success/30 bg-success/10 text-success"
                : testConnectFeedback.tone === "warning"
                  ? "border-warning/30 bg-warning/10 text-warning"
                  : "border-danger/30 bg-danger/10 text-danger"
            }`}
          >
            {testConnectFeedback.message}
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatsCard
          label="Total Accounts"
          value={kpis.total}
          helperText="Registered organization WABAs"
          icon={Smartphone}
        />
        <StatsCard
          label="Connected"
          value={kpis.connected}
          helperText="Verified with Meta Cloud API"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="Not Configured / Error"
          value={kpis.notConfiguredOrError}
          helperText="Missing token or validation error"
          icon={AlertCircle}
          tone="warning"
        />
        <StatsCard
          label="Phone Numbers"
          value={kpis.verifiedNumbers}
          helperText="Assigned business numbers"
          icon={Phone}
        />
      </div>

      {accounts.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={MessageSquare}
            title="No WhatsApp Business Accounts connected"
            description="Register your Meta WABA ID, Phone Number ID, and System User access token to enable real messaging and webhooks."
            badgeText="NOT_CONFIGURED"
            action={
              <Button size="sm" onClick={() => setWizardOpen(true)}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Connect WhatsApp Account
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {accounts.map((account) => (
            <Card
              key={account.id}
              className="flex flex-col justify-between border border-border bg-card p-5 transition-colors hover:border-border/80"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-primary/10 text-primary">
                      <MessageSquare className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">
                        {account.businessName}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {account.displayName} • {account.phoneNumber}
                      </p>
                    </div>
                  </div>
                  <StatusBadge
                    label={account.runtimeStatus}
                    tone={runtimeBadgeTone(account.runtimeStatus)}
                    withDot
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-3 text-xs">
                  <div>
                    <span className="text-[11px] text-muted-foreground">
                      WABA ID
                    </span>
                    <p className="truncate font-mono text-[11px] text-foreground">
                      {account.wabaId}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-muted-foreground">
                      Phone Number ID
                    </span>
                    <p className="truncate font-mono text-[11px] text-foreground">
                      {account.phoneNumberId}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-muted-foreground">
                      Quality Rating
                    </span>
                    <p className="font-medium text-foreground">
                      {account.qualityRating}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-muted-foreground">
                      Messaging Limit
                    </span>
                    <p className="font-medium text-foreground">
                      {account.messagingLimit}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    {account.webhookStatus}
                  </span>
                  <span>Last synced: {account.lastSynced}</span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3.5">
                <Badge variant="outline" className="text-[11px]">
                  {account.hasEncryptedCredential
                    ? "Encrypted Credential"
                    : "No Account Token"}
                </Badge>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleValidateAccount(account.id)}
                  >
                    Validate
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveAccountId(account.id)}
                  >
                    Inspect Account
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <WhatsAppSetupWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        webhookCallbackUrl={envSummary?.webhookCallbackUrl}
        onComplete={async (payload) => {
          const res = await createWhatsAppAccountAction(payload);
          if (res.success && res.data) {
            setActiveAccountId(res.data.id);
            toast({
              title:
                res.data.status === "CONNECTED"
                  ? "WhatsApp account connected"
                  : `Saved (${res.data.status})`,
              description:
                res.data.error ??
                `${payload.businessName} registered in PostgreSQL.`,
              tone: res.data.status === "CONNECTED" ? "success" : "warning",
            });
            await loadAccounts();
            router.refresh();
          }
          return res;
        }}
      />

      <WhatsAppAccountDrawer
        account={activeAccount}
        open={Boolean(activeAccount)}
        onOpenChange={(open) => {
          if (!open) setActiveAccountId(null);
        }}
        onValidate={handleValidateAccount}
        onUpdate={async (id, patch) => {
          const res = await updateWhatsAppAccountAction({ id, ...patch });
          if (!res.success) {
            toast({
              title: "Update failed",
              description: res.error ?? "Permission denied or validation error.",
              tone: "danger",
            });
            return res;
          }
          toast({
            title: "WhatsApp account updated",
            tone: "success",
          });
          await loadAccounts();
          router.refresh();
          return res;
        }}
        onDelete={async (id) => {
          const res = await deleteWhatsAppAccountAction({ id });
          if (!res.success) {
            toast({
              title: "Delete failed",
              description: res.error ?? "Permission denied.",
              tone: "danger",
            });
            return;
          }
          toast({
            title: "WhatsApp account removed",
            tone: "success",
          });
          await loadAccounts();
          router.refresh();
        }}
      />
      <Dialog
        open={manualTestOpen}
        onOpenChange={(open) => {
          if (!sendingManualTest) {
            setManualTestOpen(open);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Manual WhatsApp Test Message</DialogTitle>
            <DialogDescription>
              Explicitly dispatch a single test message through the configured
              Meta Cloud API test sender. No message is sent until you confirm
              a verified test recipient below.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <label
                htmlFor="manual-test-recipient"
                className="font-medium text-foreground"
              >
                Verified Test Recipient Phone (with country code)
              </label>
              <Input
                id="manual-test-recipient"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="e.g. 918445646300"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="manual-test-type"
                className="font-medium text-foreground"
              >
                Message Format
              </label>
              <Select
                id="manual-test-type"
                value={testType}
                onChange={(e) =>
                  setTestType(e.target.value === "text" ? "text" : "template")
                }
              >
                <option value="template">
                  Approved Test Template (recommended for first message)
                </option>
                <option value="text">Free-form Text Message</option>
              </Select>
            </div>

            {testType === "template" ? (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="manual-test-template"
                    className="font-medium text-foreground"
                  >
                    Template Name
                  </label>
                  <Input
                    id="manual-test-template"
                    value={testTemplateName}
                    onChange={(e) => setTestTemplateName(e.target.value)}
                    placeholder="hello_world"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="manual-test-lang"
                    className="font-medium text-foreground"
                  >
                    Language Code
                  </label>
                  <Input
                    id="manual-test-lang"
                    value={testLanguageCode}
                    onChange={(e) => setTestLanguageCode(e.target.value)}
                    placeholder="en_US"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label
                  htmlFor="manual-test-body"
                  className="font-medium text-foreground"
                >
                  Test Message Text
                </label>
                <Textarea
                  id="manual-test-body"
                  rows={3}
                  value={testMessageBody}
                  onChange={(e) => setTestMessageBody(e.target.value)}
                />
              </div>
            )}

            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-border bg-muted/20 p-2.5">
              <input
                type="checkbox"
                checked={testRecipientConfirmed}
                onChange={(e) => setTestRecipientConfirmed(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 rounded border-border accent-primary"
              />
              <span className="text-[11px] leading-relaxed text-muted-foreground">
                I confirm this recipient is verified in Meta Developer App test
                recipients and authorize sending one manual test message.
              </span>
            </label>

            {manualTestResult ? (
              <div
                className={`rounded-lg border px-3 py-2 text-xs ${
                  manualTestResult.ok
                    ? "border-success/30 bg-success/10 text-success"
                    : "border-danger/30 bg-danger/10 text-danger"
                }`}
              >
                {manualTestResult.message}
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={sendingManualTest}
              onClick={() => setManualTestOpen(false)}
            >
              Close
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={
                sendingManualTest ||
                !testRecipientConfirmed ||
                !testRecipient.trim()
              }
              onClick={() => void handleSendManualTestMessage()}
              className="gap-1.5"
            >
              {sendingManualTest ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>
                {sendingManualTest ? "Sending..." : "Send Manual Test Message"}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
