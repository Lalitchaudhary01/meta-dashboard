"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Code2,
  Database,
  Layers,
  MessageSquare,
  Plug,
  Sparkles,
  Zap,
} from "lucide-react";

import { IntegrationDetailsDrawer } from "@/components/integrations/integration-details-drawer";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { PageHeader } from "@/components/shared/page-header";
import { SearchInput } from "@/components/shared/search-input";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import type {
  IntegrationCategory,
  IntegrationStatus,
  WorkspaceIntegration,
} from "@/types/admin";

const CATEGORY_TABS: readonly ("All" | IntegrationCategory)[] = [
  "All",
  "Messaging",
  "CRM",
  "Marketing",
  "Analytics",
  "Productivity",
  "Developer Tools",
];

function getCategoryIcon(category: IntegrationCategory) {
  switch (category) {
    case "Messaging":
      return MessageSquare;
    case "CRM":
      return Database;
    case "Marketing":
      return Zap;
    case "Analytics":
      return BarChart3;
    case "Productivity":
      return Layers;
    case "Developer Tools":
      return Code2;
  }
}

function statusTone(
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

export function IntegrationsWorkspace() {
  const { integrations } = useCrmState();
  const { toast } = useToast();

  const [category, setCategory] = useState<"All" | IntegrationCategory>("All");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);

  const activeIntegration = useMemo(
    () => integrations.find((item) => item.id === activeId) ?? null,
    [integrations, activeId]
  );

  const kpis = useMemo(() => {
    const connected = integrations.filter(
      (i) => i.status === "Connected"
    ).length;
    const attention = integrations.filter(
      (i) => i.status === "Requires Attention"
    ).length;
    const comingSoon = integrations.filter(
      (i) => i.status === "Coming Soon"
    ).length;
    return {
      total: integrations.length,
      connected,
      attention,
      comingSoon,
    };
  }, [integrations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return integrations.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [integrations, category, statusFilter, search]);

  const handleUpdate = (
    id: string,
    patch: Partial<WorkspaceIntegration>
  ) => {
    crmActions.updateIntegration(id, patch);
    toast({
      title: "Integration updated",
      description: "Saved demo integration configuration state.",
      tone: "success",
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integrations"
        description="Connect ConnectFlow with external CRM, marketing and productivity tools."
        actions={
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/dashboard/developers">
              API &amp; Webhooks
              <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatsCard
          label="Total Connectors"
          value={kpis.total}
          helperText="Available catalog integrations"
          icon={Plug}
        />
        <StatsCard
          label="Connected (Demo)"
          value={kpis.connected}
          helperText="Active in workspace preview"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="Requires Attention"
          value={kpis.attention}
          helperText="Awaiting credential or OAuth finish"
          icon={AlertTriangle}
          tone="warning"
        />
        <StatsCard
          label="Coming Soon"
          value={kpis.comingSoon}
          helperText="Scheduled for Phase 2 backend"
          icon={Sparkles}
        />
      </div>

      {/* Category Tabs & Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab;
            const count =
              tab === "All"
                ? integrations.length
                : integrations.filter((i) => i.category === tab).length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setCategory(tab)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <span>{tab}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0 text-[10px] tabular-nums",
                    active ? "bg-primary-foreground/20" : "bg-background"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search integrations..."
              ariaLabel="Search integrations"
              className="w-full sm:w-64"
            />
            <FilterDropdown
              label="Status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { label: "All statuses", value: "all" },
                { label: "Connected", value: "Connected" },
                { label: "Not Connected", value: "Not Connected" },
                { label: "Requires Attention", value: "Requires Attention" },
                { label: "Coming Soon", value: "Coming Soon" },
              ]}
            />
          </div>
          <p className="text-[11px] text-muted-foreground">
            Connectors simulate configuration locally; live OAuth rolls out in
            Phase 2.
          </p>
        </div>
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Plug}
          title="No integrations match your filter"
          description="Try another category or clear your search query."
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setCategory("All");
                setStatusFilter("all");
                setSearch("");
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => {
            const Icon = getCategoryIcon(item.category);
            return (
              <Card
                key={item.id}
                className="flex flex-col justify-between border border-border bg-card p-5 transition-colors hover:border-border/80"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-foreground">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          {item.name}
                        </h3>
                        <span className="text-[11px] text-muted-foreground">
                          {item.category}
                        </span>
                      </div>
                    </div>
                    <StatusBadge
                      label={item.status}
                      tone={statusTone(item.status)}
                      withDot
                    />
                  </div>

                  <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>

                  <div className="flex flex-wrap gap-1">
                    {item.requiredPermissions.slice(0, 2).map((perm) => (
                      <Badge
                        key={perm}
                        variant="default"
                        className="font-mono text-[10px]"
                      >
                        {perm}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3.5">
                  <span className="text-[11px] text-muted-foreground">
                    Synced: {item.lastSynced}
                  </span>
                  <Button
                    type="button"
                    variant={
                      item.status === "Not Connected" ||
                      item.status === "Requires Attention"
                        ? "default"
                        : "outline"
                    }
                    size="sm"
                    onClick={() => setActiveId(item.id)}
                  >
                    {item.status === "Coming Soon"
                      ? "Details"
                      : item.status === "Connected"
                        ? "Configure"
                        : "Connect"}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <IntegrationDetailsDrawer
        integration={activeIntegration}
        open={Boolean(activeIntegration)}
        onOpenChange={(open) => {
          if (!open) setActiveId(null);
        }}
        onUpdate={handleUpdate}
      />
    </div>
  );
}
