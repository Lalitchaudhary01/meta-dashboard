"use client";

import { useMemo, useState } from "react";
import { Globe, Laptop, LogOut, MonitorSmartphone } from "lucide-react";

import { SettingsSectionCard } from "@/components/shared/settings/settings-layout";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AccountSession } from "@/types/settings";

interface ActiveSessionsProps {
  sessions: readonly AccountSession[];
  onRevokeSession: (sessionId: string) => void;
  onRevokeOtherSessions: () => void;
}

export function ActiveSessions({
  sessions,
  onRevokeSession,
  onRevokeOtherSessions,
}: ActiveSessionsProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AccountSession | null>(null);
  const [confirmRevokeAll, setConfirmRevokeAll] = useState(false);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeId) ?? null,
    [sessions, activeId]
  );

  const otherSessionCount = useMemo(
    () => sessions.filter((s) => !s.isCurrent).length,
    [sessions]
  );

  const columns: DataTableColumn<AccountSession>[] = [
    {
      id: "device",
      header: "Device",
      render: (row) => (
        <div className="flex items-center gap-2">
          <Laptop className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="font-medium text-foreground">{row.device}</span>
        </div>
      ),
    },
    {
      id: "browser",
      header: "Browser",
      render: (row) => (
        <span className="text-xs text-muted-foreground">{row.browser}</span>
      ),
    },
    {
      id: "operatingSystem",
      header: "Operating System",
      headerClassName: "hidden md:table-cell",
      cellClassName: "hidden md:table-cell text-muted-foreground",
      render: (row) => <span className="text-xs">{row.operatingSystem}</span>,
    },
    {
      id: "ipAddress",
      header: "IP Address",
      headerClassName: "hidden lg:table-cell",
      cellClassName: "hidden lg:table-cell",
      render: (row) => (
        <span className="font-mono text-[11px] text-muted-foreground">
          {row.ipAddress}
        </span>
      ),
    },
    {
      id: "location",
      header: "Location",
      headerClassName: "hidden xl:table-cell",
      cellClassName: "hidden xl:table-cell text-muted-foreground",
      render: (row) => <span className="text-xs">{row.location}</span>,
    },
    {
      id: "lastActive",
      header: "Last Active",
      render: (row) => (
        <span className="text-xs text-muted-foreground">{row.lastActive}</span>
      ),
    },
    {
      id: "isCurrent",
      header: "Session",
      render: (row) =>
        row.isCurrent ? (
          <StatusBadge label="Current" tone="success" withDot />
        ) : (
          <Badge variant="outline" className="text-[10px]">
            Demo Session
          </Badge>
        ),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <div
          className="flex justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => setActiveId(row.id)}
          >
            Details
          </Button>
          {!row.isCurrent ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-danger hover:text-danger"
              onClick={() => setRevokeTarget(row)}
            >
              Revoke
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <>
      <SettingsSectionCard
        title="Active Sessions (Demonstration Data)"
        description="Simulated device sessions logged for demonstration. Real session termination requires auth backend."
        headerRight={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={otherSessionCount === 0}
            onClick={() => setConfirmRevokeAll(true)}
          >
            <LogOut className="mr-1.5 h-3.5 w-3.5" />
            Revoke Other Sessions ({otherSessionCount})
          </Button>
        }
      >
        <DataTable
          rows={[...sessions]}
          columns={columns}
          getRowId={(row) => row.id}
          onRowClick={(row) => setActiveId(row.id)}
          ariaLabel="Active workspace demo sessions table"
        />
      </SettingsSectionCard>

      <SideDrawer
        open={Boolean(activeSession)}
        onOpenChange={(open) => {
          if (!open) setActiveId(null);
        }}
        title={activeSession?.device ?? "Session Details"}
        subtitle="Simulated Device Session Record"
        widthClass="w-full max-w-md"
        footer={
          activeSession && !activeSession.isCurrent ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-danger hover:text-danger"
              onClick={() => setRevokeTarget(activeSession)}
            >
              <LogOut className="mr-1.5 h-3.5 w-3.5" />
              Revoke Demo Session
            </Button>
          ) : undefined
        }
      >
        {activeSession ? (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <MonitorSmartphone className="h-4 w-4 text-primary" />
              {activeSession.isCurrent ? (
                <StatusBadge label="Current Session" tone="success" withDot />
              ) : (
                <Badge variant="outline">Other Demo Session</Badge>
              )}
            </div>

            <div className="divide-y divide-border rounded-lg border border-border bg-card">
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Device</span>
                <span className="font-medium text-foreground">
                  {activeSession.device}
                </span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Browser</span>
                <span className="font-medium text-foreground">
                  {activeSession.browser}
                </span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Operating System</span>
                <span className="font-medium text-foreground">
                  {activeSession.operatingSystem}
                </span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">IP Address (Demo)</span>
                <span className="font-mono text-foreground">
                  {activeSession.ipAddress}
                </span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Location</span>
                <span className="flex items-center gap-1 font-medium text-foreground">
                  <Globe className="h-3 w-3 text-muted-foreground" />
                  {activeSession.location}
                </span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Last Active</span>
                <span className="font-medium text-foreground">
                  {activeSession.lastActive}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div />
        )}
      </SideDrawer>

      <ConfirmationDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title="Revoke Demo Session"
        description={`Revoke simulated session for "${revokeTarget?.device}" (${revokeTarget?.location})?`}
        confirmLabel="Revoke Session"
        destructive
        onConfirm={() => {
          if (!revokeTarget) return;
          onRevokeSession(revokeTarget.id);
          if (activeId === revokeTarget.id) setActiveId(null);
          setRevokeTarget(null);
        }}
      />

      <ConfirmationDialog
        open={confirmRevokeAll}
        onOpenChange={setConfirmRevokeAll}
        title="Revoke All Other Demo Sessions"
        description={`Remove all ${otherSessionCount} non-current demonstration session(s)?`}
        confirmLabel="Revoke Other Sessions"
        destructive
        onConfirm={() => {
          onRevokeOtherSessions();
          setConfirmRevokeAll(false);
        }}
      />
    </>
  );
}

