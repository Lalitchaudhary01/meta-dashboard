"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Eye,
  FileText,
  Plus,
  RefreshCw,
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
import { TemplateDetailsDrawer } from "@/components/templates/template-details-drawer";
import { TemplateWizardModal } from "@/components/templates/template-wizard-modal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import { getHeaderTypeLabel } from "@/services/templates.service";
import { cn } from "@/lib/utils";
import type { ManagedTemplate, TemplateStatus } from "@/types/modules";

const STATUS_TONE: Record<TemplateStatus, StatusTone> = {
  Approved: "success",
  Pending: "warning",
  Draft: "neutral",
  Rejected: "danger",
  Paused: "warning",
  Disabled: "neutral",
};

type CategoryTab = "All" | "Marketing" | "Utility" | "Authentication";

export function TemplatesWorkspace() {
  const { templates } = useCrmState();
  const { toast } = useToast();

  const [categoryTab, setCategoryTab] = useState<CategoryTab>("All");
  const [statusFilter, setStatusFilter] = useState<"all" | TemplateStatus>("all");
  const [search, setSearch] = useState("");
  const [syncing, setSyncing] = useState(false);

  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ManagedTemplate | null>(
    null
  );
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedTemplate | null>(null);
  const [docsOpen, setDocsOpen] = useState(false);

  const kpis = useMemo(
    () => ({
      total: templates.length,
      approved: templates.filter((t) => t.status === "Approved").length,
      pending: templates.filter((t) => t.status === "Pending").length,
      rejected: templates.filter((t) => t.status === "Rejected").length,
    }),
    [templates]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (categoryTab !== "All" && t.category !== categoryTab) return false;
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.body.toLowerCase().includes(q)
      );
    });
  }, [templates, categoryTab, statusFilter, search]);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === activeTemplateId) ?? null,
    [templates, activeTemplateId]
  );

  function handleSyncDemo() {
    setSyncing(true);
    window.setTimeout(() => {
      setSyncing(false);
      toast({
        title: "Demo template sync checked",
        description:
          "Live Meta Cloud API synchronization requires connecting your WhatsApp Business Account.",
        tone: "info",
      });
    }, 650);
  }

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
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                const copy = crmActions.duplicateTemplate(tpl.id);
                if (copy) {
                  toast({
                    title: "Template duplicated",
                    description: `Created draft "${copy.name}".`,
                    tone: "success",
                  });
                }
              }}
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
        description="Create, organize and manage your WhatsApp message templates."
        badge={
          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Demo Repository
          </span>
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
              <span>View Documentation</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={syncing}
              onClick={handleSyncDemo}
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw
                className={cn(
                  "h-3.5 w-3.5 text-tertiary",
                  syncing && "animate-spin text-primary"
                )}
              />
              <span>Sync Templates</span>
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
          value={kpis.total}
          helperText="All categories & drafts"
          icon={FileText}
        />
        <StatsCard
          label="Approved"
          value={kpis.approved}
          helperText="Ready for campaigns & inbox"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="Pending Approval"
          value={kpis.pending}
          helperText="Awaiting Meta review"
          icon={Clock}
          tone="warning"
        />
        <StatsCard
          label="Rejected"
          value={kpis.rejected}
          helperText="Requires copy updates"
          icon={XCircle}
          tone="danger"
        />
      </div>

      {/* Category Tabs + Table */}
      <Card>
        <DataTableToolbar
          left={
            <>
              <div
                role="tablist"
                aria-label="Template categories"
                className="inline-flex rounded-md border border-border bg-background p-0.5"
              >
                {(
                  ["All", "Marketing", "Utility", "Authentication"] as const
                ).map((cat) => (
                  <button
                    key={cat}
                    role="tab"
                    type="button"
                    aria-selected={categoryTab === cat}
                    onClick={() => setCategoryTab(cat)}
                    className={cn(
                      "rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                      categoryTab === cat
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search template name or body..."
                ariaLabel="Search templates"
                className="w-full sm:w-60"
              />
              <FilterDropdown
                label="Status"
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as "all" | TemplateStatus)}
                options={[
                  { value: "all", label: "All Statuses" },
                  { value: "Approved", label: "Approved" },
                  { value: "Pending", label: "Pending" },
                  { value: "Draft", label: "Draft" },
                  { value: "Rejected", label: "Rejected" },
                  { value: "Paused", label: "Paused" },
                  { value: "Disabled", label: "Disabled" },
                ]}
              />
            </>
          }
        />

        <DataTable
          rows={filtered}
          columns={columns}
          getRowId={(t) => t.id}
          onRowClick={(t) => setActiveTemplateId(t.id)}
          ariaLabel="WhatsApp message templates table"
          emptyState={
            <EmptyState
              icon={FileText}
              title="No templates match your filters"
              description="Create a new WhatsApp template or clear your category filter."
              badgeText="Empty"
            />
          }
        />
      </Card>

      {/* Wizard */}
      <TemplateWizardModal
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        editingTemplate={editingTemplate}
        onSaveTemplate={(payload) => {
          if (editingTemplate) {
            crmActions.updateTemplate(editingTemplate.id, payload);
            toast({
              title: "Template updated",
              description: `"${payload.name}" saved.`,
              tone: "success",
            });
          } else {
            crmActions.createTemplate(payload);
            toast({
              title:
                payload.status === "Pending"
                  ? "Submitted for review (Demo)"
                  : "Template draft saved",
              description: `"${payload.name}" added to your template library.`,
              tone: "success",
            });
          }
        }}
      />

      {/* Details Drawer */}
      <TemplateDetailsDrawer
        template={activeTemplate}
        open={Boolean(activeTemplate)}
        onOpenChange={(open) => {
          if (!open) setActiveTemplateId(null);
        }}
        onEdit={(tpl) => {
          setEditingTemplate(tpl);
          setWizardOpen(true);
        }}
        onDuplicate={(tpl) => {
          const copy = crmActions.duplicateTemplate(tpl.id);
          if (copy) {
            toast({
              title: "Template duplicated",
              description: `Created "${copy.name}".`,
              tone: "success",
            });
          }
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
        description="Removes this template from your ConnectFlow demo library."
        confirmLabel="Delete Template"
        destructive
        onConfirm={() => {
          if (!deleteTarget) return;
          crmActions.deleteTemplate(deleteTarget.id);
          if (activeTemplateId === deleteTarget.id) setActiveTemplateId(null);
          toast({ title: `Deleted "${deleteTarget.name}"`, tone: "info" });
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
              underscores only (e.g. <code className="font-mono">order_update_v1</code>).
            </li>
            <li>
              <strong>Categories:</strong> Marketing (promotional), Utility
              (order/account updates), Authentication (OTP codes).
            </li>
            <li>
              <strong>Variables:</strong> Sequential placeholders like{" "}
              <code className="font-mono">{`{{1}}`}</code>,{" "}
              <code className="font-mono">{`{{2}}`}</code> with sample values for
              Meta review.
            </li>
            <li>
              <strong>Meta Integration:</strong> Live template synchronization
              and approval status webhooks activate once your WhatsApp Business
              Account is connected.
            </li>
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

