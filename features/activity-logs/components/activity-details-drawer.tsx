"use client";

import {
  ArrowRight,
  Clock,
  FileText,
  Globe,
  Layers,
  Lock,
  ShieldAlert,
  User,
} from "lucide-react";

import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import type { AuditLogEntry } from "@/types/admin";

interface ActivityDetailsDrawerProps {
  entry: AuditLogEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function getAuditStatusTone(
  status: AuditLogEntry["status"]
): "success" | "warning" | "danger" {
  switch (status) {
    case "Success":
      return "success";
    case "Warning":
      return "warning";
    case "Failed":
      return "danger";
  }
}

export function ActivityDetailsDrawer({
  entry,
  open,
  onOpenChange,
}: ActivityDetailsDrawerProps) {
  if (!entry) {
    return (
      <SideDrawer
        open={open}
        onOpenChange={onOpenChange}
        title="Activity Details"
      >
        <div />
      </SideDrawer>
    );
  }

  const metadataEntries = Object.entries(entry.metadata);

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Activity Details"
      subtitle={`Event ID: ${entry.id}`}
      widthClass="w-full max-w-lg"
    >
      <div className="space-y-6">
        {/* Headline & Badges */}
        <div className="space-y-2.5 rounded-lg border border-border bg-muted/20 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={entry.status}
              tone={getAuditStatusTone(entry.status)}
              withDot
            />
            <Badge variant="outline" className="text-[11px]">
              {entry.action}
            </Badge>
            <Badge variant="default" className="text-[11px]">
              {entry.category}
            </Badge>
            {entry.isSecurityEvent ? (
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-700 dark:text-amber-300"
              >
                <ShieldAlert className="mr-1 h-3 w-3" />
                Security Event
              </Badge>
            ) : null}
          </div>
          <p className="text-sm font-semibold text-foreground">
            {entry.activity}
          </p>
        </div>

        {/* Structured Details */}
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-card p-3.5 text-xs sm:grid-cols-2">
          <div className="space-y-0.5">
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <User className="h-3 w-3" />
              Actor
            </span>
            <p className="font-medium text-foreground">{entry.user}</p>
          </div>
          <div className="space-y-0.5">
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Clock className="h-3 w-3" />
              Timestamp
            </span>
            <p className="font-medium tabular-nums text-foreground">
              {entry.timestamp}
            </p>
          </div>
          <div className="space-y-0.5">
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Layers className="h-3 w-3" />
              Module
            </span>
            <p className="font-medium text-foreground">{entry.module}</p>
          </div>
          <div className="space-y-0.5">
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <FileText className="h-3 w-3" />
              Affected Resource
            </span>
            <p className="font-medium text-foreground">
              {entry.affectedResource}
            </p>
          </div>
          <div className="space-y-0.5 sm:col-span-2">
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Globe className="h-3 w-3" />
              Source IP Address (Demo)
            </span>
            <p className="font-mono text-xs text-foreground">
              {entry.demoIpAddress}
            </p>
          </div>
        </div>

        {/* Before / After Diff */}
        <div className="space-y-2.5">
          <h4 className="text-xs font-semibold text-foreground">
            Before &amp; After Changes
          </h4>
          {entry.changes && entry.changes.length > 0 ? (
            <div className="divide-y divide-border rounded-lg border border-border bg-card">
              {entry.changes.map((change, idx) => (
                <div key={`${change.field}-${idx}`} className="p-3 text-xs">
                  <p className="font-medium text-foreground">{change.field}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                      {change.before}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-medium text-primary">
                      {change.after}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
              No field-level diff payload was attached to this event.
            </div>
          )}
        </div>

        {/* Metadata */}
        <div className="space-y-2.5">
          <h4 className="text-xs font-semibold text-foreground">
            Event Metadata
          </h4>
          {metadataEntries.length > 0 ? (
            <div className="divide-y divide-border rounded-lg border border-border bg-card">
              {metadataEntries.map(([key, value]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                >
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {key}
                  </span>
                  <span className="truncate font-medium text-foreground">
                    {value}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No extra metadata properties.
            </p>
          )}
        </div>

        {/* Immutable Audit Trail Disclosure */}
        <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-3 text-[11px] text-muted-foreground">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
          <span>
            Audit log records are append-only in this workspace demo and cannot
            be edited or deleted to mirror compliance audit trail behavior.
          </span>
        </div>
      </div>
    </SideDrawer>
  );
}
