"use client";

import { useMemo, useState } from "react";
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Eye,
  List,
  Plus,
  XCircle,
} from "lucide-react";
import { CalendarView } from "@/components/scheduled/calendar-view";
import { ScheduleMessageModal } from "@/components/scheduled/schedule-message-modal";
import { ScheduledDetailsDrawer } from "@/components/scheduled/scheduled-details-drawer";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DataTableToolbar } from "@/components/shared/data-table-toolbar";
import { EmptyState } from "@/components/shared/empty-state";
import { ExportButton } from "@/components/shared/export-button";
import { PageHeader } from "@/components/shared/page-header";
import { SearchInput } from "@/components/shared/search-input";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import { buildScheduledMessagesCsv } from "@/services/analytics.service";
import { triggerCsvDownload } from "@/services/contacts.service";
import { cn } from "@/lib/utils";
import type {
  ScheduledMessage,
  ScheduledMessageStatus,
} from "@/types/modules";

const STATUS_TONE: Record<ScheduledMessageStatus, StatusTone> = {
  Upcoming: "success",
  Sent: "info",
  Failed: "danger",
  Cancelled: "neutral",
};

type StatusTab = "All" | ScheduledMessageStatus;

export function ScheduledWorkspace() {
  const { scheduledMessages, contacts, groups, templates } = useCrmState();
  const { toast } = useToast();

  const [viewMode, setViewMode] = useState<"table" | "calendar">("table");
  const [statusTab, setStatusTab] = useState<StatusTab>("All");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMsg, setEditingMsg] = useState<ScheduledMessage | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ScheduledMessage | null>(null);

  const kpis = useMemo(
    () => ({
      total: scheduledMessages.length,
      upcoming: scheduledMessages.filter((m) => m.status === "Upcoming").length,
      sent: scheduledMessages.filter((m) => m.status === "Sent").length,
      cancelled: scheduledMessages.filter((m) => m.status === "Cancelled").length,
    }),
    [scheduledMessages]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scheduledMessages.filter((m) => {
      if (statusTab !== "All" && m.status !== statusTab) return false;
      if (!q) return true;
      return (
        m.recipientName.toLowerCase().includes(q) ||
        m.phoneNumber.toLowerCase().includes(q) ||
        m.messagePreview.toLowerCase().includes(q)
      );
    });
  }, [scheduledMessages, statusTab, search]);

  const activeMessage = useMemo(
    () => scheduledMessages.find((m) => m.id === activeId) ?? null,
    [scheduledMessages, activeId]
  );

  const columns: DataTableColumn<ScheduledMessage>[] = [
    {
      id: "recipient",
      header: "Recipient",
      render: (m) => (
        <span className="font-medium text-foreground whitespace-nowrap">
          {m.recipientName}
        </span>
      ),
    },
    {
      id: "phone",
      header: "Phone Number",
      render: (m) => (
        <span className="font-mono text-[11.5px] text-muted-foreground tabular-nums whitespace-nowrap">
          {m.phoneNumber}
        </span>
      ),
    },
    {
      id: "preview",
      header: "Message Preview",
      render: (m) => (
        <span className="block max-w-[260px] truncate text-muted-foreground">
          {m.messagePreview}
        </span>
      ),
    },
    {
      id: "type",
      header: "Message Type",
      render: (m) => (
        <span className="text-foreground whitespace-nowrap">
          {m.messageType}
        </span>
      ),
    },
    {
      id: "date",
      header: "Scheduled Date",
      render: (m) => (
        <span className="tabular-nums text-foreground whitespace-nowrap">
          {m.scheduledDate}
        </span>
      ),
    },
    {
      id: "time",
      header: "Scheduled Time",
      render: (m) => (
        <span className="tabular-nums text-tertiary whitespace-nowrap">
          {m.scheduledTime} ({m.timezone})
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (m) => (
        <StatusBadge label={m.status} tone={STATUS_TONE[m.status]} />
      ),
    },
    {
      id: "createdBy",
      header: "Created By",
      render: (m) => (
        <span className="text-muted-foreground whitespace-nowrap">
          {m.createdBy}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      render: (m) => (
        <div
          className="flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setActiveId(m.id)}
            aria-label={`View schedule for ${m.recipientName}`}
            className="h-7 w-7"
          >
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {m.status === "Upcoming" ? (
            <>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setEditingMsg(m);
                  setModalOpen(true);
                }}
                aria-label="Edit schedule"
                className="h-7 w-7"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setCancelTarget(m)}
                aria-label="Cancel schedule"
                className="h-7 w-7 text-danger hover:text-danger"
              >
                <XCircle className="h-3.5 w-3.5" />
              </Button>
            </>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              crmActions.duplicateScheduledMessage(m.id);
              toast({ title: "Schedule duplicated", tone: "success" });
            }}
            aria-label="Duplicate schedule"
            className="h-7 w-7"
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Scheduled Messages"
        description="Plan and manage messages scheduled for future delivery."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Demo Queue
          </span>
        }
        actions={
          <>
            <ExportButton
              label="Export CSV"
              onExport={() => {
                triggerCsvDownload(
                  "connectflow-scheduled-messages.csv",
                  buildScheduledMessagesCsv(filtered)
                );
                toast({
                  title: `Exported ${filtered.length} scheduled item(s)`,
                  tone: "success",
                });
              }}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setViewMode((v) => (v === "table" ? "calendar" : "table"))
              }
              className="h-8 gap-1.5 text-xs"
            >
              {viewMode === "table" ? (
                <>
                  <Calendar className="h-3.5 w-3.5 text-tertiary" />
                  <span>Calendar View</span>
                </>
              ) : (
                <>
                  <List className="h-3.5 w-3.5 text-tertiary" />
                  <span>Table View</span>
                </>
              )}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingMsg(null);
                setModalOpen(true);
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Schedule Message</span>
            </Button>
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard
          label="Total Scheduled"
          value={kpis.total}
          helperText="All queued & past schedules"
          icon={CalendarClock}
        />
        <StatsCard
          label="Upcoming"
          value={kpis.upcoming}
          helperText="Awaiting scheduled window"
          icon={Clock}
          tone="success"
        />
        <StatsCard
          label="Sent"
          value={kpis.sent}
          helperText="Completed demo dispatches"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="Cancelled"
          value={kpis.cancelled}
          helperText="Cancelled before delivery"
          icon={XCircle}
        />
      </div>

      {/* Table / Calendar Card */}
      <Card>
        <DataTableToolbar
          left={
            <>
              <div
                role="tablist"
                aria-label="Scheduled message statuses"
                className="inline-flex flex-wrap rounded-md border border-border bg-background p-0.5"
              >
                {(
                  ["All", "Upcoming", "Sent", "Failed", "Cancelled"] as const
                ).map((tab) => (
                  <button
                    key={tab}
                    role="tab"
                    type="button"
                    aria-selected={statusTab === tab}
                    onClick={() => setStatusTab(tab)}
                    className={cn(
                      "rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                      statusTab === tab
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search recipient, phone, or preview..."
                ariaLabel="Search scheduled messages"
                className="w-full sm:w-64"
              />
            </>
          }
        />

        {viewMode === "table" ? (
          <DataTable
            rows={filtered}
            columns={columns}
            getRowId={(m) => m.id}
            onRowClick={(m) => setActiveId(m.id)}
            ariaLabel="Scheduled messages table"
            emptyState={
              <EmptyState
                icon={CalendarClock}
                title="No scheduled messages"
                description="Schedule a WhatsApp template or reply to see it queued here."
                badgeText="Empty"
              />
            }
          />
        ) : (
          <CalendarView
            messages={filtered}
            onSelectMessage={(m) => setActiveId(m.id)}
          />
        )}
      </Card>

      {/* Schedule / Edit Modal */}
      <ScheduleMessageModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editingMessage={editingMsg}
        contacts={contacts}
        groups={groups}
        templates={templates}
        onSave={(payload) => {
          if (editingMsg) {
            crmActions.updateScheduledMessage(editingMsg.id, payload);
            toast({ title: "Scheduled message updated", tone: "success" });
          } else {
            crmActions.createScheduledMessage(payload);
            toast({
              title:
                payload.status === "Sent"
                  ? "Message logged as sent (Demo)"
                  : "Message scheduled (Demo)",
              description: `Target: ${payload.recipientName}`,
              tone: "success",
            });
          }
        }}
      />

      {/* Details Drawer */}
      <ScheduledDetailsDrawer
        message={activeMessage}
        open={Boolean(activeMessage)}
        onOpenChange={(open) => {
          if (!open) setActiveId(null);
        }}
        onEdit={(msg) => {
          setEditingMsg(msg);
          setModalOpen(true);
        }}
        onCancelRequest={(msg) => setCancelTarget(msg)}
        onDuplicate={(msg) => {
          crmActions.duplicateScheduledMessage(msg.id);
          toast({ title: "Schedule duplicated", tone: "success" });
        }}
      />

      {/* Cancel Confirmation */}
      <ConfirmationDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        title="Cancel scheduled message?"
        description={`Stops scheduled delivery for ${cancelTarget?.recipientName ?? "this recipient"}.`}
        confirmLabel="Cancel Schedule"
        destructive
        onConfirm={() => {
          if (!cancelTarget) return;
          crmActions.setScheduledMessageStatus(cancelTarget.id, "Cancelled");
          toast({ title: "Scheduled message cancelled", tone: "info" });
        }}
      />
    </div>
  );
}

