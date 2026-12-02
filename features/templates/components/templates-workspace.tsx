"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  Eye,
  FileText,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DataTableToolbar } from "@/components/shared/data-table-toolbar";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { PageHeader } from "@/components/shared/page-header";
import { SearchInput } from "@/components/shared/search-input";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { ManagedTemplate, TemplateStatus } from "@/types/modules";
import { TEMPLATE_LANGUAGES } from "../constants/template.constants";
import { useTemplatesManager } from "../hooks/use-templates-manager";
import { getHeaderTypeLabel } from "../services/template.client.service";
import type {
  TemplateCategoryCode,
  TemplateStatusCode,
} from "../types/template.types";
import { TemplateDetailsDrawer } from "./template-details-drawer";
import { TemplateWizardModal } from "./template-wizard-modal";

const STATUS_TONE: Record<TemplateStatus, StatusTone> = {
  Approved: "success",
  Pending: "warning",
  Draft: "neutral",
  Rejected: "danger",
  Paused: "warning",
  Disabled: "neutral",
};

const CATEGORY_TABS: ReadonlyArray<{
  code: "ALL" | TemplateCategoryCode;
  label: string;
}> = [
  { code: "ALL", label: "All" },
  { code: "MARKETING", label: "Marketing" },
  { code: "UTILITY", label: "Utility" },
  { code: "AUTHENTICATION", label: "Authentication" },
];

export function TemplatesWorkspace() {
  const {
    items,
    totalCount,
    totalPages,
    page,
    pageSize,
    setPage,
    search,
    setSearch,
    categoryFilter,
    setCategoryFilter,
    statusFilter,
    setStatusFilter,
    languageFilter,
    setLanguageFilter,
    statusCounts,
    environment,
    loading,
    saving,
    syncing,
    submittingId,
    saveTemplate,
    duplicateTemplate,
    deleteTemplate,
    submitTemplate,
    syncStatuses,
  } = useTemplatesManager();

  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ManagedTemplate | null>(
    null
  );
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedTemplate | null>(null);
  const [docsOpen, setDocsOpen] = useState(false);

  const activeTemplate = useMemo(
    () => items.find((t) => t.id === activeTemplateId) ?? null,
    [items, activeTemplateId]
  );

  const rangeStart = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(totalCount, page * pageSize);

  const columns: DataTableColumn<ManagedTemplate>[] = [
    {
      id: "name",
      header: "Template Name",
      render: (tpl) => (
        <div className="min-w-0">
          <p className="font-mono text-xs font-semibold text-foreground">
            {tpl.name}
          </p>
          <p className="max-w-[280px] truncate text-[11px] text-muted-foreground">
            {tpl.body}
          </p>
        </div>
      ),
    },
    {
      id: "category",
      header: "Category",
      render: (tpl) => (
        <span className="text-foreground whitespace-nowrap">{tpl.category}</span>
      ),
    },
    {
      id: "language",
      header: "Language",
      render: (tpl) => (
        <span className="text-muted-foreground whitespace-nowrap">
          {tpl.language}
        </span>
      ),
    },
    {
      id: "headerType",
      header: "Header Type",
      render: (tpl) => (
        <span className="text-muted-foreground whitespace-nowrap">
          {getHeaderTypeLabel(tpl.headerType)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (tpl) => (
        <StatusBadge label={tpl.status} tone={STATUS_TONE[tpl.status]} />
      ),
    },
    {
      id: "updatedAt",
      header: "Last Updated",
      render: (tpl) => (
        <span className="text-tertiary tabular-nums whitespace-nowrap">
          {tpl.updatedAt}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      render: (tpl) => {
        const editable =
          tpl.status === "Draft" ||
          tpl.status === "Rejected" ||
          tpl.status === "Paused";
        const submittable =
          tpl.status === "Draft" || tpl.status === "Rejected";
        return (
          <div
            className="flex items-center justify-end gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setActiveTemplateId(tpl.id)}
              aria-label={`View ${tpl.name}`}
              className="h-7 w-7"
            >
              <Eye className="h-3.5 w-3.5" />
            </Button>
            {editable ? (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setEditingTemplate(tpl);
                  setWizardOpen(true);
                }}
                aria-label={`Edit ${tpl.name}`}
                className="h-7 w-7"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            {submittable && environment.isConfigured ? (
              <Button
                variant="ghost"
                size="icon"
                disabled={submittingId === tpl.id}
                onClick={() => void submitTemplate(tpl)}
                aria-label={`Submit ${tpl.name} to Meta`}
                className="h-7 w-7 text-primary hover:text-primary"
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void duplicateTemplate(tpl)}
              aria-label={`Duplicate ${tpl.name}`}
              className="h-7 w-7"
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDeleteTarget(tpl)}
              aria-label={`Delete ${tpl.name}`}
              className="h-7 w-7 text-danger hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Message Templates"
        description="Create, organize, submit, and synchronize your WhatsApp message templates."
        badge={
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  environment.isConfigured ? "bg-success" : "bg-warning"
                )}
              />
              {environment.isConfigured
                ? "Meta Templates Ready"
                : "Meta API Not Configured"}
            </span>
            {!environment.isConfigured ? (
              <Link
                href="/dashboard/channels/whatsapp"
                className="text-[11px] font-medium text-primary hover:underline"
              >
                Connect Account
              </Link>
            ) : null}
          </div>
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDocsOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <BookOpen className="h-3.5 w-3.5 text-tertiary" />
              <span>View Guidelines</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={syncing || !environment.isConfigured}
              onClick={() => void syncStatuses()}
              title={
                environment.isConfigured
                  ? "Sync template approval statuses with Meta Cloud API"
                  : environment.reason ?? "Configure Meta credentials first"
              }
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw
                className={cn(
                  "h-3.5 w-3.5 text-tertiary",
                  syncing && "animate-spin text-primary"
                )}
              />
              <span>{syncing ? "Syncing..." : "Sync Templates"}</span>
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingTemplate(null);
                setWizardOpen(true);
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Template</span>
            </Button>
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard
          label="Total Templates"
          value={statusCounts.total}
          helperText="All categories & drafts"
          icon={FileText}
        />
        <StatsCard
          label="Approved"
          value={statusCounts.approved}
          helperText="Ready for inbox & campaigns"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="Pending Approval"
          value={statusCounts.pending}
          helperText="Awaiting Meta review"
          icon={Clock}
          tone="warning"
        />
        <StatsCard
          label="Rejected"
          value={statusCounts.rejected}
          helperText="Requires copy updates"
          icon={XCircle}
          tone="danger"
        />
      </div>

      {/* Category Tabs + Filters + Table */}
      <Card>
        <DataTableToolbar
          left={
            <>
              <div
                role="tablist"
                aria-label="Template categories"
                className="inline-flex rounded-md border border-border bg-background p-0.5"
              >
                {CATEGORY_TABS.map((cat) => (
                  <button
                    key={cat.code}
                    role="tab"
                    type="button"
                    aria-selected={categoryFilter === cat.code}
                    onClick={() => setCategoryFilter(cat.code)}
                    className={cn(
                      "rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                      categoryFilter === cat.code
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search template name or body..."
                ariaLabel="Search templates"
                className="w-full sm:w-56"
              />
              <FilterDropdown
                label="Status"
                value={statusFilter}
                onChange={(v) =>
                  setStatusFilter(v as "ALL" | TemplateStatusCode)
                }
                options={[
                  { value: "ALL", label: "All Statuses" },
                  { value: "APPROVED", label: "Approved" },
                  { value: "PENDING", label: "Pending" },
                  { value: "DRAFT", label: "Draft" },
                  { value: "REJECTED", label: "Rejected" },
                  { value: "PAUSED", label: "Paused" },
                  { value: "DISABLED", label: "Disabled" },
                ]}
              />
              <FilterDropdown
                label="Language"
                value={languageFilter}
                onChange={setLanguageFilter}
                options={[
                  { value: "ALL", label: "All Languages" },
                  ...TEMPLATE_LANGUAGES.map((l) => ({
                    value: l.code,
                    label: l.label,
                  })),
                ]}
              />
            </>
          }
        />

        <DataTable
          rows={items}
          columns={columns}
          getRowId={(t) => t.id}
          onRowClick={(t) => setActiveTemplateId(t.id)}
          ariaLabel="WhatsApp message templates table"
          emptyState={
            <EmptyState
              icon={FileText}
              title={
                loading
                  ? "Loading templates..."
                  : "No templates match your filters"
              }
              description={
                loading
                  ? "Fetching workspace templates..."
                  : "Create a new WhatsApp template draft or clear your filters."
              }
              badgeText={loading ? "Loading" : "Empty"}
            />
          }
        />

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Showing {rangeStart}–{rangeEnd} of {totalCount} templates
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 gap-1 px-2.5 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </Button>
            <span className="px-2 tabular-nums">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 gap-1 px-2.5 text-xs"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Wizard */}
      <TemplateWizardModal
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        editingTemplate={editingTemplate}
        metaConfigured={environment.isConfigured}
        saving={saving}
        onSaveTemplate={(payload) => saveTemplate(editingTemplate, payload)}
      />

      {/* Details Drawer */}
      <TemplateDetailsDrawer
        template={activeTemplate}
        open={Boolean(activeTemplate)}
        metaConfigured={environment.isConfigured}
        submitting={Boolean(
          activeTemplate && submittingId === activeTemplate.id
        )}
        syncing={syncing}
        onOpenChange={(open) => {
          if (!open) setActiveTemplateId(null);
        }}
        onEdit={(tpl) => {
          setEditingTemplate(tpl);
          setWizardOpen(true);
        }}
        onDuplicate={(tpl) => {
          void duplicateTemplate(tpl);
        }}
        onSubmitToMeta={(tpl) => {
          void submitTemplate(tpl);
        }}
        onRefreshStatus={(tpl) => {
          void syncStatuses(tpl.id);
        }}
        onDeleteRequest={(tpl) => setDeleteTarget(tpl)}
      />

      {/* Delete Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete "${deleteTarget?.name ?? "template"}"?`}
        description="Removes this template from your ConnectFlow workspace and, if synced, attempts removal in Meta WhatsApp Manager."
        confirmLabel="Delete Template"
        destructive
        onConfirm={() => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          if (activeTemplateId === target.id) setActiveTemplateId(null);
          setDeleteTarget(null);
          void deleteTemplate(target);
        }}
      />

      {/* Guidelines Dialog */}
      <Dialog open={docsOpen} onOpenChange={setDocsOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>WhatsApp Template Guidelines</DialogTitle>
            <DialogDescription>
              Official Meta Cloud API template rules enforced by ConnectFlow.
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-2 text-xs text-muted-foreground list-disc pl-4 leading-relaxed">
            <li>
              <strong>Template Names:</strong> Lowercase letters, digits, and
              underscores only (e.g.{" "}
              <code className="font-mono">order_update_v1</code>).
            </li>
            <li>
              <strong>Categories:</strong> Marketing (promotional), Utility
              (order/account updates), Authentication (OTP codes).
            </li>
            <li>
              <strong>Variables:</strong> Sequential placeholders starting at{" "}
              <code className="font-mono">{`{{1}}`}</code>,{" "}
              <code className="font-mono">{`{{2}}`}</code> with sample values
              required before Meta submission.
            </li>
            <li>
              <strong>Meta Integration:</strong> Live submission, rejection
              reasons, and approval status synchronization require connected WABA
              credentials. Local Draft creation works anytime.
            </li>
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
