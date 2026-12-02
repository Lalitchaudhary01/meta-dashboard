"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Info,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from "lucide-react";

import { WhatsAppAccountDrawer } from "@/components/channels/whatsapp-account-drawer";
import { WhatsAppSetupWizard } from "@/components/channels/whatsapp-setup-wizard";
import { PageHeader } from "@/components/shared/page-header";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import type { WhatsAppAccountConnectionStatus } from "@/types/admin";

function connectionTone(
  status: WhatsAppAccountConnectionStatus
): "success" | "warning" | "danger" | "neutral" {
  switch (status) {
    case "Connected":
      return "success";
    case "Pending Setup":
      return "warning";
    case "Requires Attention":
      return "danger";
    case "Not Connected":
    case "Disconnected":
      return "neutral";
  }
}

export function WhatsAppAccountsWorkspace() {
  const { whatsappAccounts } = useCrmState();
  const { toast } = useToast();

  const [wizardOpen, setWizardOpen] = useState(false);
  const [activeAccountId, setActiveAccountId] = useState<string | null>(null);

  const activeAccount = useMemo(
    () =>
      whatsappAccounts.find((item) => item.id === activeAccountId) ?? null,
    [whatsappAccounts, activeAccountId]
  );

  const kpis = useMemo(() => {
    const connected = whatsappAccounts.filter(
      (a) => a.connectionStatus === "Connected"
    ).length;
    const pendingOrAttention = whatsappAccounts.filter(
      (a) =>
        a.connectionStatus === "Pending Setup" ||
        a.connectionStatus === "Requires Attention"
    ).length;
    const verifiedNumbers = whatsappAccounts.filter(
      (a) => a.phoneNumber && a.phoneNumber !== "Not assigned"
    ).length;
    return {
      total: whatsappAccounts.length,
      connected,
      pendingOrAttention,
      verifiedNumbers,
    };
  }, [whatsappAccounts]);

  const handleRefreshAll = () => {
    for (const acc of whatsappAccounts) {
      if (acc.connectionStatus === "Connected") {
        crmActions.updateWhatsAppAccount(acc.id, {
          lastSynced: "Checked just now (Demo)",
        });
      }
    }
    toast({
      title: "Channel status refreshed",
      description:
        "Evaluated local Demo Mode account states. No live Meta API calls made.",
      tone: "info",
    });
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
              onClick={handleRefreshAll}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Refresh Status
            </Button>
            <Button type="button" size="sm" onClick={() => setWizardOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Connect WhatsApp
            </Button>
          </>
        }
      />

      {/* Honest Demo Mode Banner */}
      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Info className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-foreground">
                Meta Cloud API Connection — Demo Mode
              </p>
              <Badge variant="outline" className="text-[10px]">
                No live OAuth configured
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Live Meta Embedded Signup and Cloud API webhooks are planned for
              Phase 2. Use the onboarding wizard to preview and test account
              states safely with demo data.
            </p>
          </div>
        </div>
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatsCard
          label="Total Accounts"
          value={kpis.total}
          helperText="Configured workspace slots"
          icon={Smartphone}
        />
        <StatsCard
          label="Connected (Demo)"
          value={kpis.connected}
          helperText="Active in local sandbox state"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="Pending / Attention"
          value={kpis.pendingOrAttention}
          helperText="Awaiting onboarding or setup"
          icon={AlertCircle}
          tone="warning"
        />
        <StatsCard
          label="Phone Numbers"
          value={kpis.verifiedNumbers}
          helperText="Assigned display phone numbers"
          icon={Phone}
        />
      </div>

      {/* Account Cards Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {whatsappAccounts.map((account) => (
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
                  label={account.connectionStatus}
                  tone={connectionTone(account.connectionStatus)}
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
                Status: {account.accountStatus}
              </Badge>
              <div className="flex items-center gap-2">
                {account.connectionStatus === "Not Connected" ||
                account.connectionStatus === "Disconnected" ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setWizardOpen(true)}
                  >
                    Connect
                  </Button>
                ) : null}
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

      <WhatsAppSetupWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        onComplete={(account) => {
          const created = crmActions.addDemoWhatsAppAccount(account);
          setActiveAccountId(created.id);
          toast({
            title: "Demo WhatsApp account added",
            description: `${created.businessName} (${created.phoneNumber}) saved in Demo Mode.`,
            tone: "success",
          });
        }}
      />

      <WhatsAppAccountDrawer
        account={activeAccount}
        open={Boolean(activeAccount)}
        onOpenChange={(open) => {
          if (!open) setActiveAccountId(null);
        }}
        onOpenWizard={() => setWizardOpen(true)}
        onUpdate={(id, patch) => {
          crmActions.updateWhatsAppAccount(id, patch);
          toast({
            title: "Account updated",
            description: "Demo WhatsApp channel configuration saved.",
            tone: "success",
          });
        }}
      />
    </div>
  );
}
