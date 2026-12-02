"use client";

import { useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Info,
  KeyRound,
  Plug,
  Unplug,
} from "lucide-react";

import { ActivityTimeline } from "@/components/shared/activity-timeline";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  IntegrationStatus,
  WorkspaceIntegration,
} from "@/types/admin";

interface IntegrationDetailsDrawerProps {
  integration: WorkspaceIntegration | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdate: (id: string, patch: Partial<WorkspaceIntegration>) => void;
}

function integrationStatusTone(
  status: IntegrationStatus
): "success" | "warning" | "info" | "neutral" {
  switch (status) {
    case "Connected":
      return "success";
    case "Requires Attention":
      return "warning";
    case "Coming Soon":
      return "info";
    case "Not Connected":
      return "neutral";
  }
}

function DrawerInner({
  integration,
  onUpdate,
}: {
  integration: WorkspaceIntegration;
  onUpdate: (id: string, patch: Partial<WorkspaceIntegration>) => void;
}) {
  const [fieldValues, setFieldValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(integration.configFields.map((f) => [f.key, f.value]))
  );
  const [showDocs, setShowDocs] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const isComingSoon = integration.status === "Coming Soon";
  const isConnected = integration.status === "Connected";

  const buildUpdatedFields = () =>
    integration.configFields.map((field) => {
      const raw = fieldValues[field.key] ?? "";
      return {
        ...field,
        value: field.masked && raw ? "••••••••demo" : raw,
      };
    });

  const handleConnectOrSave = () => {
    onUpdate(integration.id, {
      status: "Connected",
      lastSynced: "Just now (Demo)",
      configFields: buildUpdatedFields(),
      recentEvents: [
        {
          id: `ie-${integration.recentEvents.length + 10}`,
          title: isConnected
            ? "Configuration saved (Demo)"
            : "Integration connected (Demo)",
          description: `${integration.name} settings saved in local workspace simulation.`,
          timestamp: "Just now",
        },
        ...integration.recentEvents,
      ],
    });
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={integration.status}
              tone={integrationStatusTone(integration.status)}
              withDot
            />
            <Badge variant="outline" className="text-[11px]">
              {integration.category}
            </Badge>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => setShowDocs((prev) => !prev)}
          >
            <BookOpen className="mr-1.5 h-3.5 w-3.5" />
            {showDocs ? "Hide Guide" : "Setup Guide"}
          </Button>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          {integration.description}
        </p>

        <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-3 text-[11px] text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
          <span>
            UI Simulation Mode: Connecting or saving credentials previews the
            configuration flow locally without performing third-party OAuth
            exchanges.
          </span>
        </div>

        {showDocs ? (
          <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground">
                {integration.name} Documentation
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-primary">
                Phase 2 OAuth
                <ExternalLink className="h-3 w-3" />
              </span>
            </div>
            <ol className="list-inside list-decimal space-y-1 text-[11px] text-muted-foreground">
              <li>
                Verify workspace prerequisites listed under Requirements below.
              </li>
              <li>
                Enter the account identifiers or masked demo credentials.
              </li>
              <li>
                Click Connect (Demo) to preview active sync telemetry inside
                ConnectFlow.
              </li>
            </ol>
          </div>
        ) : null}

        {/* Requirements & Permissions */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2 rounded-lg border border-border bg-card p-3.5">
            <h4 className="text-xs font-semibold text-foreground">
              Requirements
            </h4>
            <ul className="space-y-1.5 text-[11px] text-muted-foreground">
              {integration.requirements.map((req) => (
                <li key={req} className="flex items-start gap-1.5">
                  <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
                  <span>{req}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2 rounded-lg border border-border bg-card p-3.5">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <KeyRound className="h-3.5 w-3.5 text-primary" />
              Required Scopes
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {integration.requiredPermissions.map((perm) => (
                <span
                  key={perm}
                  className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-foreground"
                >
                  {perm}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Configuration Fields */}
        <div className="space-y-3">
          <h4 className="text-xs font-semibold text-foreground">
            Configuration Settings
          </h4>
          {integration.configFields.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
              {isComingSoon
                ? "Configuration fields will unlock when this connector launches in Phase 2."
                : "No extra connection fields required. Managed via Workspace API keys or webhooks."}
            </div>
          ) : (
            <div className="space-y-3 rounded-lg border border-border bg-card p-3.5">
              {integration.configFields.map((field) => (
                <div key={field.key} className="space-y-1">
                  <label className="text-[11px] font-medium text-foreground">
                    {field.label}
                  </label>
                  <Input
                    type={field.masked ? "password" : "text"}
                    value={fieldValues[field.key] ?? ""}
                    placeholder={field.placeholder}
                    disabled={isComingSoon}
                    onChange={(e) =>
                      setFieldValues((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Sync Events */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-foreground">
              Integration Activity
            </h4>
            <span className="text-[11px] text-muted-foreground">
              Last synced: {integration.lastSynced}
            </span>
          </div>
          <ActivityTimeline
            items={integration.recentEvents}
            emptyMessage="No integration events yet."
          />
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          {isConnected ? (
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
            <div />
          )}

          {isComingSoon ? (
            <Button type="button" size="sm" disabled>
              Coming Soon (Phase 2)
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={handleConnectOrSave}>
              <Plug className="mr-1.5 h-3.5 w-3.5" />
              {isConnected ? "Save Configuration" : "Connect (Demo)"}
            </Button>
          )}
        </div>
      </div>

      <ConfirmationDialog
        open={confirmDisconnect}
        onOpenChange={setConfirmDisconnect}
        title={`Disconnect ${integration.name}`}
        description={`Disconnecting ${integration.name} pauses local demo sync previews until reconnected.`}
        confirmLabel="Disconnect"
        destructive
        onConfirm={() => {
          onUpdate(integration.id, {
            status: "Not Connected",
            lastSynced: "Disconnected",
          });
          setConfirmDisconnect(false);
        }}
      />
    </>
  );
}

export function IntegrationDetailsDrawer({
  integration,
  open,
  onOpenChange,
  onUpdate,
}: IntegrationDetailsDrawerProps) {
  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={integration?.name ?? "Integration Details"}
      subtitle={
        integration ? `${integration.category} Connector` : undefined
      }
      widthClass="w-full max-w-lg"
    >
      {integration ? (
        <DrawerInner
          key={integration.id}
          integration={integration}
          onUpdate={onUpdate}
        />
      ) : (
        <div />
      )}
    </SideDrawer>
  );
}
