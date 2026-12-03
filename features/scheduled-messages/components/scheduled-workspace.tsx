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
import { CalendarView } from "./calendar-view";
import { ScheduleMessageModal } from "./schedule-message-modal";
import { ScheduledDetailsDrawer } from "./scheduled-details-drawer";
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
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { useCrmState } from "@/lib/crm-store";
import { useScheduledMessages } from "../hooks/use-scheduled-messages";
import type { ScheduledMessageStatusCode } from "../types/scheduled.types";
import { useToast } from "@/providers/toast-provider";
import { buildScheduledMessagesCsv } from "../services/scheduled.service";
import { triggerCsvDownload, cn } from "@/lib/utils";
import type {
  ScheduledMessage,
  ScheduledMessageStatus,
} from "@/types/modules";

const STATUS_TONE: Record<ScheduledMessageStatus, StatusTone> = {
  Draft: "neutral",
  Upcoming: "success",
  Scheduled: "info",
  Queued: "warning",
  Processing: "info",
  Sent: "info",
  Delivered: "success",
  Read: "success",
  Failed: "danger",
  Cancelled: "neutral",
};

export function ScheduledWorkspace() {
  const { contacts, groups, templates } = useCrmState();
  const { toast } = useToast();
  const {
    uiItems: filtered,
    page,
    totalCount,
    totalPages,
    kpis,
    readiness,
    query,
    setQuery,
    loading,
    createScheduled,
    updateScheduled,
    cancelScheduled,
    duplicateScheduled,
    retryScheduled,
  } = useScheduledMessages();

  const [viewMode, setViewMode] = useState<"table" | "calendar">("table");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMsg, setEditingMsg] = useState<ScheduledMessage | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ScheduledMessage | null>(null);

  const activeMessage = useMemo(
    () => filtered.find((m) => m.id === activeId) ?? null,
    [filtered, activeId]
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
          {m.status === "Upcoming" ||
          m.status === "Draft" ||
          m.status === "Scheduled" ? (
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
          {m.status === "Failed" ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={async () => {
                const res = await retryScheduled(m.id);
                if (res.success) {
                  toast({ title: "Retry queued", tone: "success" });
                } else {
                  toast({ title: "Retry failed", description: res.error, tone: "danger" });
                }
              }}
              aria-label="Retry failed schedule"
              className="h-7 w-7 text-warning hover:text-warning"
            >
              <Copy className="h-3.5 w-3.5 hidden" />
              <XCircle className="h-3.5 w-3.5 rotate-45" />
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            onClick={async () => {
              const res = await duplicateScheduled(m.id);
              if (res.success) {
                toast({ title: "Schedule duplicated as Draft", tone: "success" });
              } else {
                toast({ title: "Duplicate failed", description: res.error, tone: "danger" });
              }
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
        description="Plan and manage messages scheduled for future WhatsApp delivery."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {readiness.canScheduleLive ? "BullMQ Live Queue" : "Draft Mode"}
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

      {!readiness.canScheduleLive && readiness.reason ? (
        <div className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-xs text-foreground">
          <p className="font-semibold">WhatsApp Scheduling Readiness</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {readiness.reason}
          </p>
        </div>
      ) : null}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard
          label="Total Scheduled"
          value={kpis.total}
          helperText="All workspace schedules"
          icon={CalendarClock}
        />
        <StatsCard
          label="Scheduled / Queued"
          value={kpis.scheduled}
          helperText="Awaiting scheduled window"
          icon={Clock}
          tone="success"
        />
        <StatsCard
          label="Sent / Delivered"
          value={kpis.sentOrDelivered}
          helperText="Delivered via Meta Cloud API"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="Failed / Cancelled"
          value={kpis.failed + kpis.cancelled}
          helperText={`${kpis.failed} failed · ${kpis.cancelled} cancelled`}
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
                  [
                    { label: "All", value: "ALL" },
                    { label: "Draft", value: "DRAFT" },
                    { label: "Scheduled", value: "SCHEDULED" },
                    { label: "Sent", value: "SENT" },
                    { label: "Delivered", value: "DELIVERED" },
                    { label: "Read", value: "READ" },
                    { label: "Failed", value: "FAILED" },
                    { label: "Cancelled", value: "CANCELLED" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.value}
                    role="tab"
                    type="button"
                    aria-selected={query.status === tab.value}
                    onClick={() =>
                      setQuery((prev) => ({
                        ...prev,
                        status: tab.value as ScheduledMessageStatusCode | "ALL",
                        page: 1,
                      }))
                    }
                    className={cn(
                      "rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                      query.status === tab.value
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <SearchInput
                value={query.search}
                onChange={(val) =>
                  setQuery((prev) => ({ ...prev, search: val, page: 1 }))
                }
                placeholder="Search recipient, phone, or preview..."
                ariaLabel="Search scheduled messages"
                className="w-full sm:w-64"
              />
              <FilterDropdown
                label="Type"
                value={query.messageType}
                onChange={(v) =>
                  setQuery((prev) => ({
                    ...prev,
                    messageType: v as "ALL" | "TEMPLATE" | "SESSION_REPLY",
                    page: 1,
                  }))
                }
                options={[
                  { value: "ALL", label: "All Types" },
                  { value: "TEMPLATE", label: "Templates" },
                  { value: "SESSION_REPLY", label: "Session Replies" },
                ]}
              />
            </>
          }
        />

        {viewMode === "table" ? (
          <>
            <DataTable
              rows={filtered}
              columns={columns}
              getRowId={(m) => m.id}
              onRowClick={(m) => setActiveId(m.id)}
              ariaLabel="Scheduled messages table"
              emptyState={
                <EmptyState
                  icon={CalendarClock}
                  title={loading ? "Loading schedules..." : "No scheduled messages"}
                  description="Schedule a WhatsApp template or reply to see it queued here."
                  badgeText={loading ? "Loading" : "Empty"}
                />
              }
            />
            {totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
                <span>
                  Page {page} of {totalPages} ({totalCount} total)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() =>
                      setQuery((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))
                    }
                    className="h-7 text-xs"
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() =>
                      setQuery((prev) => ({
                        ...prev,
                        page: Math.min(totalPages, prev.page + 1),
                      }))
                    }
                    className="h-7 text-xs"
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </>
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
        readiness={readiness}
        onSave={async (payload) => {
          if (editingMsg) {
            const res = await updateScheduled({
              id: editingMsg.id,
              whatsappAccountId: payload.whatsappAccountId ?? null,
              contactId: payload.contactId,
              messageType:
                payload.messageType === "Template" ? "TEMPLATE" : "SESSION_REPLY",
              templateId: payload.templateId ?? null,
              content: payload.messagePreview,
              variableMappings: payload.variableMappings,
              scheduledDate: payload.scheduledDate,
              scheduledTime: payload.scheduledTime,
              timezone: payload.timezone,
              internalNotes: payload.internalNotes,
              scheduleNow: payload.status !== "Draft",
            });
            if (res.success) {
              toast({ title: "Scheduled message updated", tone: "success" });
            } else {
              toast({ title: "Update failed", description: res.error, tone: "danger" });
            }
          } else if (payload.contactId) {
            const res = await createScheduled({
              whatsappAccountId: payload.whatsappAccountId ?? null,
              contactId: payload.contactId,
              messageType:
                payload.messageType === "Template" ? "TEMPLATE" : "SESSION_REPLY",
              templateId: payload.templateId ?? null,
              content: payload.messagePreview,
              variableMappings: payload.variableMappings,
              scheduledDate: payload.scheduledDate,
              scheduledTime: payload.scheduledTime,
              timezone: payload.timezone,
              internalNotes: payload.internalNotes,
              saveAsDraft: payload.status === "Draft",
            });
            if (res.success) {
              toast({
                title:
                  payload.status === "Draft"
                    ? "Saved scheduled draft"
                    : "Message scheduled",
                description: `Target: ${payload.recipientName}`,
                tone: "success",
              });
            } else {
              toast({ title: "Schedule failed", description: res.error, tone: "danger" });
            }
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
        onDuplicate={async (msg) => {
          const res = await duplicateScheduled(msg.id);
          if (res.success) {
            toast({ title: "Schedule duplicated as Draft", tone: "success" });
          } else {
            toast({ title: "Duplicate failed", description: res.error, tone: "danger" });
          }
        }}
        onRetry={async (msg) => {
          const res = await retryScheduled(msg.id);
          if (res.success) {
            toast({ title: "Retry enqueued", tone: "success" });
          } else {
            toast({ title: "Retry failed", description: res.error, tone: "danger" });
          }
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
        onConfirm={async () => {
          if (!cancelTarget) return;
          const res = await cancelScheduled(cancelTarget.id);
          if (res.success) {
            toast({ title: "Scheduled message cancelled", tone: "info" });
          } else {
            toast({ title: "Cancel failed", description: res.error, tone: "danger" });
          }
        }}
      />
    </div>
  );
}

