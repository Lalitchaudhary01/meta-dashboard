"use client";

import Link from "next/link";
import { Copy, Edit3, ExternalLink, RotateCcw, XCircle } from "lucide-react";
import { ActivityTimeline } from "@/components/shared/activity-timeline";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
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

interface ScheduledDetailsDrawerProps {
  message: ScheduledMessage | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (msg: ScheduledMessage) => void;
  onCancelRequest: (msg: ScheduledMessage) => void;
  onDuplicate: (msg: ScheduledMessage) => void;
  onRetry?: (msg: ScheduledMessage) => void;
}

export function ScheduledDetailsDrawer({
  message,
  open,
  onOpenChange,
  onEdit,
  onCancelRequest,
  onDuplicate,
  onRetry,
}: ScheduledDetailsDrawerProps) {
  if (!message) return null;

  const isUpcoming =
    message.status === "Draft" ||
    message.status === "Upcoming" ||
    message.status === "Scheduled";

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={message.recipientName}
      subtitle={message.phoneNumber}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" size="sm" asChild className="gap-1.5 text-xs">
            <Link
              href={
                message.recipientType === "group" && message.groupId
                  ? `/dashboard/groups/${message.groupId}`
                  : "/dashboard/contacts"
              }
            >
              <ExternalLink className="h-3.5 w-3.5" />
              View Recipient
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onDuplicate(message)}
              className="gap-1.5 text-xs"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </Button>
            {message.status === "Failed" && onRetry ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onRetry(message)}
                className="gap-1.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry Dispatch
              </Button>
            ) : null}
            {isUpcoming ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onCancelRequest(message)}
                  className="gap-1.5 text-xs text-danger hover:text-danger"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    onOpenChange(false);
                    onEdit(message);
                  }}
                  className="gap-1.5 text-xs"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </Button>
              </>
            ) : null}
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <StatusBadge
            label={message.status}
            tone={STATUS_TONE[message.status]}
          />
          <span className="text-xs text-tertiary">
            Created by {message.createdBy}
          </span>
        </div>

        <div className="rounded-lg border border-emerald-200/70 bg-primary-light/40 p-3.5 text-xs space-y-1.5 dark:border-emerald-900/50">
          {message.templateName ? (
            <p className="font-mono text-[11px] font-semibold text-primary">
              Template: {message.templateName}
            </p>
          ) : null}
          <p className="leading-relaxed text-foreground">
            {message.messagePreview}
          </p>
        </div>

        <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3.5 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Message type</span>
            <span className="font-medium text-foreground">
              {message.messageType}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Scheduled date</span>
            <span className="tabular-nums text-foreground">
              {message.scheduledDate}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Scheduled time</span>
            <span className="tabular-nums text-foreground">
              {message.scheduledTime}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Timezone</span>
            <span className="text-foreground">{message.timezone}</span>
          </div>
          {message.metaMessageId ? (
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Meta Message ID</span>
              <span className="truncate font-mono text-[11px] text-foreground">
                {message.metaMessageId}
              </span>
            </div>
          ) : null}
          {message.attemptCount && message.attemptCount > 0 ? (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Attempts</span>
              <span className="tabular-nums text-foreground">
                {message.attemptCount}
              </span>
            </div>
          ) : null}
          {message.errorMessage ? (
            <div className="rounded border border-danger/30 bg-danger/10 p-2 text-[11px] text-danger">
              {message.errorMessage}
            </div>
          ) : null}
        </div>

        {message.internalNotes ? (
          <div className="rounded-md border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
            <strong className="text-foreground">Note:</strong>{" "}
            {message.internalNotes}
          </div>
        ) : null}

        <Separator />

        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">
            Activity Timeline
          </p>
          <ActivityTimeline items={message.activities} />
        </div>
      </div>
    </SideDrawer>
  );
}

