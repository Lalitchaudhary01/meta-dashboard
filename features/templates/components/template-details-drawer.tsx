"use client";

import { Copy, Edit3, Info, Trash2 } from "lucide-react";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { TemplatePreview } from "@/components/shared/template-preview";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { getHeaderTypeLabel } from "../services/template.client.service";
import { formatNumber } from "@/lib/utils";
import type { ManagedTemplate, TemplateStatus } from "@/types/modules";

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
  onOpenChange: (open: boolean) => void;
  onEdit: (tpl: ManagedTemplate) => void;
  onDuplicate: (tpl: ManagedTemplate) => void;
  onDeleteRequest: (tpl: ManagedTemplate) => void;
}

export function TemplateDetailsDrawer({
  template,
  open,
  onOpenChange,
  onEdit,
  onDuplicate,
  onDeleteRequest,
}: TemplateDetailsDrawerProps) {
  if (!template) return null;

  const canEdit =
    template.status === "Draft" ||
    template.status === "Rejected" ||
    template.status === "Paused";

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
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onDuplicate(template)}
              className="gap-1.5 text-xs"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </Button>
            {canEdit ? (
              <Button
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
          <div className="flex justify-between">
            <span className="text-muted-foreground">Created date</span>
            <span className="tabular-nums text-foreground">
              {template.createdAt}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Messages sent (Demo)</span>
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
              <p className="text-[11px] text-tertiary">
                Live template verification and Meta approval webhooks require
                official Meta WhatsApp Cloud API integration.
              </p>
            </div>
          </div>
        </div>
      </div>
    </SideDrawer>
  );
}

