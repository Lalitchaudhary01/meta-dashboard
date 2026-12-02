"use client";

import { useState } from "react";
import {
  Activity,
  CheckCircle2,
  Edit3,
  Phone,
  RefreshCw,
  ShieldCheck,
  Unplug,
  X,
} from "lucide-react";

import { ActivityTimeline } from "@/components/shared/activity-timeline";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  WhatsAppAccountConnectionStatus,
  WhatsAppBusinessAccount,
} from "@/types/admin";

interface WhatsAppAccountDrawerProps {
  account: WhatsAppBusinessAccount | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdate: (id: string, patch: Partial<WhatsAppBusinessAccount>) => void;
  onOpenWizard: () => void;
}

function getConnectionTone(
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

function EditAccountForm({
  account,
  onSave,
  onCancel,
}: {
  account: WhatsAppBusinessAccount;
  onSave: (patch: Partial<WhatsAppBusinessAccount>) => void;
  onCancel: () => void;
}) {
  const [businessName, setBusinessName] = useState(account.businessName);
  const [displayName, setDisplayName] = useState(account.displayName);
  const [phoneNumber, setPhoneNumber] = useState(account.phoneNumber);

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">
          Edit Account Labels (Demo)
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={onCancel}
        >
          <X className="mr-1 h-3 w-3" />
          Cancel
        </Button>
      </div>
      <div className="space-y-1">
        <label className="text-[11px] text-muted-foreground">
          Business Name
        </label>
        <Input
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="text-[11px] text-muted-foreground">
            Display Name
          </label>
          <Input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] text-muted-foreground">
            Phone Number
          </label>
          <Input
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
          />
        </div>
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          onClick={() =>
            onSave({
              businessName: businessName.trim() || account.businessName,
              displayName: displayName.trim() || account.displayName,
              phoneNumber: phoneNumber.trim() || account.phoneNumber,
            })
          }
        >
          Save Details
        </Button>
      </div>
    </div>
  );
}

export function WhatsAppAccountDrawer({
  account,
  open,
  onOpenChange,
  onUpdate,
  onOpenWizard,
}: WhatsAppAccountDrawerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  if (!account) {
    return (
      <SideDrawer
        open={open}
        onOpenChange={onOpenChange}
        title="WhatsApp Account Details"
      >
        <div />
      </SideDrawer>
    );
  }

  const isEditing = editingId === account.id;

  return (
    <>
      <SideDrawer
        open={open}
        onOpenChange={(next) => {
          if (!next) setEditingId(null);
          onOpenChange(next);
        }}
        title={account.businessName}
        subtitle={`WABA ID: ${account.wabaId}`}
        widthClass="w-full max-w-lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            {account.connectionStatus === "Connected" ||
            account.connectionStatus === "Pending Setup" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-danger hover:text-danger"
                onClick={() => setConfirmDisconnect(true)}
              >
                <Unplug className="mr-1.5 h-3.5 w-3.5" />
                Disconnect
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onOpenChange(false);
                  onOpenWizard();
                }}
              >
                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                Run Setup Wizard
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                onUpdate(account.id, {
                  lastSynced: "Synced just now (Demo)",
                })
              }
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Refresh Status
            </Button>
          </div>
        }
      >
        <div className="space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge
                label={account.connectionStatus}
                tone={getConnectionTone(account.connectionStatus)}
                withDot
              />
              <Badge variant="outline" className="text-[11px]">
                {account.accountStatus}
              </Badge>
              <Badge variant="default" className="text-[11px]">
                Quality: {account.qualityRating}
              </Badge>
            </div>
            {!isEditing ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingId(account.id)}
              >
                <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                Edit
              </Button>
            ) : null}
          </div>

          {isEditing ? (
            <EditAccountForm
              key={account.id}
              account={account}
              onCancel={() => setEditingId(null)}
              onSave={(patch) => {
                onUpdate(account.id, patch);
                setEditingId(null);
              }}
            />
          ) : null}

          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">API Health: </span>
            {account.apiHealth}
          </div>

          {/* Identifiers & Phone Numbers */}
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Phone className="h-3.5 w-3.5 text-primary" />
              Channel &amp; Phone Identifiers
            </h4>
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-card p-3.5 text-xs sm:grid-cols-2">
              <div>
                <span className="text-[11px] text-muted-foreground">
                  Display Name
                </span>
                <p className="font-medium text-foreground">
                  {account.displayName}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground">
                  Phone Number
                </span>
                <p className="font-medium text-foreground">
                  {account.phoneNumber}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground">
                  Phone Number ID
                </span>
                <p className="font-mono text-[11px] text-foreground">
                  {account.phoneNumberId}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground">
                  Business Portfolio ID
                </span>
                <p className="font-mono text-[11px] text-foreground">
                  {account.portfolioId}
                </p>
              </div>
            </div>
          </div>

          {/* Sync & Limits */}
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              Capacity &amp; Webhook Health
            </h4>
            <div className="divide-y divide-border rounded-lg border border-border bg-card text-xs">
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">Messaging Limit</span>
                <span className="font-medium text-foreground">
                  {account.messagingLimit}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">Template Sync</span>
                <span className="font-medium text-foreground">
                  {account.templateSyncStatus}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">Webhook Status</span>
                <span className="font-medium text-foreground">
                  {account.webhookStatus}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <span className="text-muted-foreground">Last Synced</span>
                <span className="font-medium text-foreground">
                  {account.lastSynced}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Activity className="h-3.5 w-3.5 text-primary" />
              Channel Activity
            </h4>
            <ActivityTimeline
              items={account.recentEvents}
              emptyMessage="No channel events recorded yet."
            />
          </div>
        </div>
      </SideDrawer>

      <ConfirmationDialog
        open={confirmDisconnect}
        onOpenChange={setConfirmDisconnect}
        title="Disconnect Demo Channel"
        description={`Disconnect ${account.businessName} (${account.phoneNumber}) from the ConnectFlow workspace? You can reconnect via the setup wizard anytime.`}
        confirmLabel="Disconnect"
        destructive
        onConfirm={() => {
          onUpdate(account.id, {
            connectionStatus: "Disconnected",
            webhookStatus: "Disconnected in demo workspace",
            apiHealth: "Disconnected (Demo Mode)",
          });
          setConfirmDisconnect(false);
        }}
      />
    </>
  );
}
