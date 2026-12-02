"use client";

import {
  AlertTriangle,
  Copy,
  Edit3,
  Info,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { TemplatePreview } from "@/components/shared/template-preview";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn, formatNumber } from "@/lib/utils";
import type { ManagedTemplate, TemplateStatus } from "@/types/modules";
import { getHeaderTypeLabel } from "../services/template.client.service";

const TEMPLATE_STATUS_TONE: Record<TemplateStatus, StatusTone> = {
  Approved: "success",
  Pending: "warning",
  Draft: "neutral",
  Rejected: "danger",
  Paused: "warning",
  Disabled: "neutral",
};

interface TemplateDetailsDrawerProps {
  template: ManagedTemplate | null;
  open: boolean;
  metaConfigured: boolean;
  submitting?: boolean;
  syncing?: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (tpl: ManagedTemplate) => void;
  onDuplicate: (tpl: ManagedTemplate) => void;
  onDeleteRequest: (tpl: ManagedTemplate) => void;
  onSubmitToMeta?: (tpl: ManagedTemplate) => void;
  onRefreshStatus?: (tpl: ManagedTemplate) => void;
}

export function TemplateDetailsDrawer({
  template,
  open,
  metaConfigured,
  submitting = false,
  syncing = false,
  onOpenChange,
  onEdit,
  onDuplicate,
  onDeleteRequest,
  onSubmitToMeta,
  onRefreshStatus,
}: TemplateDetailsDrawerProps) {
  if (!template) return null;

  const canEdit =
    template.status === "Draft" ||
    template.status === "Rejected" ||
    template.status === "Paused";
  const canSubmit =
    template.status === "Draft" || template.status === "Rejected";
  const canRefresh =
    template.status === "Pending" ||
    template.status === "Approved" ||
    template.status === "Paused" ||
    Boolean(template.metaTemplateId);

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={template.name}
      subtitle={`${template.category} · ${template.language}`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onDeleteRequest(template)}
            className="gap-1.5 text-xs text-danger hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onDuplicate(template)}
              className="gap-1.5 text-xs"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </Button>
            {canRefresh && onRefreshStatus ? (
              <Button
                variant="outline"
                size="sm"
                disabled={!metaConfigured || syncing}
                onClick={() => onRefreshStatus(template)}
                className="gap-1.5 text-xs"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", syncing && "animate-spin")}
                />
                Refresh Status
              </Button>
            ) : null}
            {canEdit ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onOpenChange(false);
                  onEdit(template);
                }}
                className="gap-1.5 text-xs"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Draft
              </Button>
            ) : null}
            {canSubmit && onSubmitToMeta ? (
              <Button
                size="sm"
                disabled={!metaConfigured || submitting}
                onClick={() => onSubmitToMeta(template)}
                className="gap-1.5 text-xs"
              >
                <Send className="h-3.5 w-3.5" />
                {submitting
                  ? "Submitting..."
                  : metaConfigured
                    ? "Submit to Meta"
                    : "Meta API Required"}
              </Button>
            ) : null}
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <StatusBadge
            label={template.status}
            tone={TEMPLATE_STATUS_TONE[template.status]}
          />
          <span className="text-xs text-tertiary">
            Updated {template.updatedAt}
          </span>
        </div>

        {template.status === "Rejected" && template.rejectionReason ? (
          <div className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft/50 p-3 text-xs text-danger">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Meta Rejection Reason</p>
              <p className="mt-0.5 text-[11.5px] opacity-90">
                {template.rejectionReason}
              </p>
            </div>
          </div>
        ) : null}

        <TemplatePreview
          headerType={template.headerType}
          headerText={template.headerText}
          body={template.body}
          footer={template.footer}
          sampleValues={template.sampleValues}
          buttons={template.buttons}
        />

        <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3.5 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Category</span>
            <span className="font-medium text-foreground">
              {template.category}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Language</span>
            <span className="text-foreground">{template.language}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Header type</span>
            <span className="text-foreground">
              {getHeaderTypeLabel(template.headerType)}
            </span>
          </div>
          {template.metaTemplateId ? (
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Meta Template ID</span>
              <span className="truncate font-mono text-[11px] text-foreground">
                {template.metaTemplateId}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span className="text-muted-foreground">Created date</span>
            <span className="tabular-nums text-foreground">
              {template.createdAt}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Messages sent</span>
            <span className="font-medium tabular-nums text-foreground">
              {formatNumber(template.sentCount)}
            </span>
          </div>
        </div>

        <Separator />

        <div className="space-y-2">
          <p className="text-xs font-semibold text-foreground">
            Approval & Sync Information
          </p>
          <div className="flex items-start gap-2 rounded-lg border border-border bg-secondary/40 p-3 text-xs text-muted-foreground leading-relaxed">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="space-y-1">
              <p className="text-foreground">{template.approvalNote}</p>
              {!metaConfigured ? (
                <p className="text-[11px] text-tertiary">
                  Connect your WhatsApp Business Account credentials to submit
                  drafts and sync approval statuses directly with Meta.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </SideDrawer>
  );
}
