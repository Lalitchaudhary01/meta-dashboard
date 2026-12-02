"use client";

import { useState } from "react";
import {
  Activity,
  Edit3,
  KeyRound,
  Phone,
  RefreshCw,
  ShieldCheck,
  Trash2,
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
import type { ActionResult } from "@/types/api";
import type {
  WhatsAppAccountWithRuntime,
  WhatsAppRuntimeBadge,
} from "../types/whatsapp-account.types";

interface WhatsAppAccountDrawerProps {
  account: WhatsAppAccountWithRuntime | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdate: (
    id: string,
    patch: {
      businessName?: string;
      displayName?: string;
      displayPhoneNumber?: string;
      accessToken?: string;
      status?: "DISCONNECTED" | "PENDING_SETUP";
    }
  ) => Promise<ActionResult<{ id: string }>>;
  onValidate: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

function runtimeTone(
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

function EditAccountForm({
  account,
  onSave,
  onCancel,
}: {
  account: WhatsAppAccountWithRuntime;
  onSave: (patch: {
    businessName?: string;
    displayName?: string;
    displayPhoneNumber?: string;
    accessToken?: string;
  }) => Promise<ActionResult<{ id: string }>>;
  onCancel: () => void;
}) {
  const [businessName, setBusinessName] = useState(account.businessName);
  const [displayName, setDisplayName] = useState(account.displayName);
  const [phoneNumber, setPhoneNumber] = useState(account.phoneNumber);
  const [accessToken, setAccessToken] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await onSave({
        businessName: businessName.trim() || account.businessName,
        displayName: displayName.trim() || account.displayName,
        displayPhoneNumber: phoneNumber.trim() || account.phoneNumber,
        ...(accessToken.trim() ? { accessToken: accessToken.trim() } : {}),
      });
      if (res.success) {
        onCancel();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">
          Update Account &amp; Credentials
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
            Display Phone
          </label>
          <Input
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-1">
        <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <KeyRound className="h-3 w-3" />
          Rotate System User Access Token (optional)
        </label>
        <Input
          type="password"
          value={accessToken}
          onChange={(e) => setAccessToken(e.target.value)}
          placeholder="Leave blank to keep existing encrypted token"
        />
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          disabled={saving}
          onClick={() => void handleSave()}
        >
          {saving ? "Saving..." : "Save Configuration"}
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
  onValidate,
  onDelete,
}: WhatsAppAccountDrawerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    "disconnect" | "delete" | null
  >(null);
  const [busy, setBusy] = useState(false);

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
            <div className="flex items-center gap-2">
              {account.runtimeStatus !== "DISCONNECTED" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => setConfirmAction("disconnect")}
                >
                  <Unplug className="mr-1.5 h-3.5 w-3.5" />
                  Disconnect
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-danger hover:text-danger"
                disabled={busy}
                onClick={() => setConfirmAction("delete")}
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Delete
              </Button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onValidate(account.id);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <RefreshCw
                className={`mr-1.5 h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`}
              />
              {busy ? "Validating..." : "Validate with Meta"}
            </Button>
          </div>
        }
      >
        <div className="space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge
                label={account.runtimeStatus}
                tone={runtimeTone(account.runtimeStatus)}
                withDot
              />
              <Badge variant="outline" className="text-[11px]">
                {account.hasEncryptedCredential
                  ? "Encrypted token stored"
                  : "Env fallback / unset"}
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
              onSave={(patch) => onUpdate(account.id, patch)}
            />
          ) : null}

          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">API Status: </span>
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
        open={confirmAction === "disconnect"}
        onOpenChange={(v) => {
          if (!v) setConfirmAction(null);
        }}
        title="Disconnect WhatsApp Account"
        description={`Disconnect ${account.businessName} (${account.phoneNumber}) from ConnectFlow? Outbound sends using this account will pause until revalidated.`}
        confirmLabel="Disconnect"
        destructive
        onConfirm={async () => {
          setBusy(true);
          try {
            await onUpdate(account.id, { status: "DISCONNECTED" });
            setConfirmAction(null);
          } finally {
            setBusy(false);
          }
        }}
      />

      <ConfirmationDialog
        open={confirmAction === "delete"}
        onOpenChange={(v) => {
          if (!v) setConfirmAction(null);
        }}
        title="Delete WhatsApp Account"
        description={`Remove ${account.businessName} (${account.phoneNumber}) and its stored encrypted credentials? Historical conversations will be preserved.`}
        confirmLabel="Delete Account"
        destructive
        onConfirm={async () => {
          setBusy(true);
          try {
            await onDelete(account.id);
            setConfirmAction(null);
            onOpenChange(false);
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}
