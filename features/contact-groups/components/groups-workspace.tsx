"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Download,
  Edit3,
  Eye,
  FolderKanban,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { GroupFormModal } from "./group-form-modal";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DataTableToolbar } from "@/components/shared/data-table-toolbar";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { FormModal } from "@/components/shared/form-modal";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { SearchInput } from "@/components/shared/search-input";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { normalizeDigits } from "@/features/contacts";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useCrmState } from "@/lib/crm-store";
import { cn, formatNumber, triggerCsvDownload } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import { createContactGroupAction } from "../actions/create-group.action";
import { deleteContactGroupAction } from "../actions/delete-group.action";
import { updateContactGroupAction } from "../actions/update-group.action";
import { useGroupsQuery } from "../hooks/use-groups-query";
import {
  buildGroupsCsv,
  resolveGroupMembers,
} from "../services/group.client.service";
import type { PaginatedGroupsResult } from "../types/group.types";
import type { ContactGroup, GroupType } from "@/types/crm";

const PAGE_SIZE = 10;

export function GroupsWorkspace() {
  const router = useRouter();
  const { contacts, groups } = useCrmState();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  const [typeFilter, setTypeFilter] = useState<"all" | GroupType>("all");
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [formOpen, setFormOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ContactGroup | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContactGroup | null>(null);
  const [importGroupOpen, setImportGroupOpen] = useState(false);
  const [importGroupName, setImportGroupName] = useState("");
  const [importPhonesText, setImportPhonesText] = useState("");
  const [mutating, setMutating] = useState(false);

  const initialBootstrapGroups = useMemo<PaginatedGroupsResult>(() => {
    const uniqueIds = new Set<string>();
    groups.forEach((g) => g.memberIds.forEach((id) => uniqueIds.add(id)));
    return {
      items: groups.slice(0, PAGE_SIZE).map((g) => ({
        ...g,
        memberCount: g.memberIds.length,
      })),
      total: groups.length,
      page: 1,
      pageSize: PAGE_SIZE,
      totalPages: Math.max(1, Math.ceil(groups.length / PAGE_SIZE)),
      stats: {
        totalGroups: groups.length,
        staticCount: groups.filter((g) => g.type === "static").length,
        dynamicCount: groups.filter((g) => g.type === "dynamic").length,
        totalUniqueMembers: uniqueIds.size,
      },
    };
  }, [groups]);

  const {
    data: pagedResult,
    loading: queryLoading,
    error: queryError,
    refetch,
  } = useGroupsQuery(initialBootstrapGroups, {
    page,
    pageSize: PAGE_SIZE,
    search: debouncedSearch,
    type: typeFilter,
  });

  const enrichedGroups = useMemo(() => {
    return pagedResult.items.map((group) => {
      const resolved = resolveGroupMembers(group, contacts);
      const count =
        group.type === "dynamic"
          ? resolved.length
          : Math.max(group.memberCount ?? 0, resolved.length);
      return {
        group,
        members: resolved,
        memberCount: count,
      };
    });
  }, [pagedResult.items, contacts]);

  const kpis = pagedResult.stats;

  const refreshAll = async () => {
    await refetch();
    router.refresh();
  };

  const columns: DataTableColumn<(typeof enrichedGroups)[number]>[] = [
    {
      id: "name",
      header: "Group Name",
      render: ({ group }) => (
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: group.color }}
          />
          <div className="min-w-0">
            <p className="font-medium text-foreground">{group.name}</p>
            <p className="max-w-[260px] truncate text-[11px] text-muted-foreground">
              {group.description}
            </p>
          </div>
        </div>
      ),
    },
    {
      id: "members",
      header: "Members",
      align: "right",
      render: ({ memberCount }) => (
        <span className="font-medium text-foreground tabular-nums">
          {formatNumber(memberCount)}
        </span>
      ),
    },
    {
      id: "type",
      header: "Group Type",
      render: ({ group }) => (
        <StatusBadge
          label={group.type === "dynamic" ? "Dynamic Segment" : "Static Group"}
          tone={group.type === "dynamic" ? "info" : "success"}
        />
      ),
    },
    {
      id: "createdBy",
      header: "Created By",
      render: ({ group }) => (
        <span className="text-muted-foreground whitespace-nowrap">
          {group.createdBy}
        </span>
      ),
    },
    {
      id: "createdAt",
      header: "Created Date",
      render: ({ group }) => (
        <span className="text-tertiary tabular-nums whitespace-nowrap">
          {group.createdAt}
        </span>
      ),
    },
    {
      id: "updatedAt",
      header: "Last Updated",
      render: ({ group }) => (
        <span className="text-muted-foreground tabular-nums whitespace-nowrap">
          {group.updatedAt}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      render: ({ group }) => (
        <div
          className="flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="icon"
            asChild
            aria-label={`View ${group.name}`}
            className="h-7 w-7"
          >
            <Link href={`/dashboard/groups/${group.id}`}>
              <Eye className="h-3.5 w-3.5" />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setEditingGroup(group);
              setFormOpen(true);
            }}
            aria-label={`Edit ${group.name}`}
            className="h-7 w-7"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setDeleteTarget(group)}
            aria-label={`Delete ${group.name}`}
            className="h-7 w-7 text-danger hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  function handleExportGroups() {
    triggerCsvDownload(
      "connectflow-groups.csv",
      buildGroupsCsv(pagedResult.items, contacts)
    );
    toast({
      title: `Exported ${pagedResult.items.length} group(s)`,
      description: "Saved as connectflow-groups.csv.",
      tone: "success",
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contact Groups"
        description="Organize contacts into targeted groups for efficient communication."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setImportGroupOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5 text-tertiary" />
              <span>Import Group</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportGroups}
              className="h-8 gap-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5 text-tertiary" />
              <span>Export Groups</span>
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingGroup(null);
                setFormOpen(true);
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Group</span>
            </Button>
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard
          label="Total Groups"
          value={kpis.totalGroups}
          helperText="All static & dynamic audiences"
          icon={FolderKanban}
        />
        <StatsCard
          label="Total Group Members"
          value={kpis.totalUniqueMembers}
          helperText="Unique contacts in static groups"
          icon={Users}
          tone="success"
        />
        <StatsCard
          label="Static Groups"
          value={kpis.staticCount}
          helperText="Curated manual lists"
          icon={Layers}
        />
        <StatsCard
          label="Dynamic Segments"
          value={kpis.dynamicCount}
          helperText="Live rule-evaluated lists"
          icon={Sparkles}
          tone="success"
        />
      </div>

      {queryError ? (
        <div className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {queryError}
        </div>
      ) : null}

      {/* Table / Card Container */}
      <Card>
        <DataTableToolbar
          left={
            <>
              <SearchInput
                value={search}
                onChange={(val) => {
                  setSearch(val);
                  setPage(1);
                }}
                placeholder="Search groups or descriptions..."
                ariaLabel="Search groups"
                className="w-full sm:w-64"
              />
              <FilterDropdown
                label="Type"
                value={typeFilter}
                onChange={(v) => {
                  setTypeFilter(v as "all" | GroupType);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All Types" },
                  { value: "static", label: "Static Group" },
                  { value: "dynamic", label: "Dynamic Segment" },
                ]}
              />
            </>
          }
          right={
            <div className="flex items-center gap-2">
              {queryLoading ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Syncing
                </span>
              ) : null}
              <div className="inline-flex rounded-md border border-border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  aria-label="Table view"
                  className={cn(
                    "inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium cursor-pointer",
                    viewMode === "table"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <List className="h-3.5 w-3.5" />
                  <span>Table</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("cards")}
                  aria-label="Card view"
                  className={cn(
                    "inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium cursor-pointer",
                    viewMode === "cards"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>Cards</span>
                </button>
              </div>
            </div>
          }
        />

        {viewMode === "table" ? (
          <DataTable
            rows={enrichedGroups}
            columns={columns}
            getRowId={({ group }) => group.id}
            onRowClick={({ group }) =>
              router.push(`/dashboard/groups/${group.id}`)
            }
            ariaLabel="Contact groups table"
            emptyState={
              <EmptyState
                icon={FolderKanban}
                title="No groups match your filters"
                description="Create a static group or dynamic segment to organize your audience."
                badgeText="Empty"
              />
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 p-4 pt-1 md:grid-cols-2 lg:grid-cols-3">
            {enrichedGroups.map(({ group, memberCount }) => (
              <Card
                key={group.id}
                onClick={() => router.push(`/dashboard/groups/${group.id}`)}
                className="cursor-pointer hover:border-foreground/20"
              >
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: group.color }}
                      />
                      <h3 className="truncate text-sm font-semibold text-foreground">
                        {group.name}
                      </h3>
                    </div>
                    <StatusBadge
                      label={group.type === "dynamic" ? "Dynamic" : "Static"}
                      tone={group.type === "dynamic" ? "info" : "success"}
                    />
                  </div>

                  <p className="line-clamp-2 text-xs text-muted-foreground leading-relaxed">
                    {group.description}
                  </p>

                  <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
                    <span className="font-medium text-foreground tabular-nums">
                      {formatNumber(memberCount)} members
                    </span>
                    <span className="text-[11px] text-tertiary">
                      Updated {group.updatedAt}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Pagination
          page={pagedResult.page}
          pageSize={PAGE_SIZE}
          totalItems={pagedResult.total}
          onPageChange={setPage}
        />
      </Card>

      {/* Create / Edit Group Modal */}
      <GroupFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        editingGroup={editingGroup}
        contacts={contacts}
        onSaveGroup={async (payload) => {
          if (editingGroup) {
            const res = await updateContactGroupAction({
              id: editingGroup.id,
              ...payload,
            });
            if (res.success) {
              toast({
                title: "Group updated",
                description: `"${payload.name}" saved.`,
                tone: "success",
              });
              await refreshAll();
            }
            return res;
          }

          const res = await createContactGroupAction(payload);
          if (res.success) {
            toast({
              title:
                payload.type === "dynamic"
                  ? "Dynamic segment created"
                  : "Group created",
              description: `"${payload.name}" is ready for campaigns.`,
              tone: "success",
            });
            await refreshAll();
          }
          return res;
        }}
      />

      {/* Match Phone List into Group Modal */}
      <FormModal
        open={importGroupOpen}
        onOpenChange={setImportGroupOpen}
        title="Create Group from Phone Numbers"
        description="Paste or upload phone numbers to match against your organization contact directory."
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!importGroupName.trim() || mutating) return;
            const phoneDigits = importPhonesText
              .split(/[\n,;]+/)
              .map((p) => normalizeDigits(p))
              .filter((p) => p.length >= 7);
            const matchedIds = contacts
              .filter((c) =>
                phoneDigits.includes(normalizeDigits(`${c.countryCode}${c.phone}`))
              )
              .map((c) => c.id);

            setMutating(true);
            try {
              const res = await createContactGroupAction({
                name: importGroupName.trim(),
                description:
                  "Static audience created by matching directory phone numbers.",
                color: "#16A36A",
                type: "static",
                memberIds: matchedIds,
                tags: ["Imported"],
              });
              if (!res.success) {
                toast({
                  title: "Could not create group",
                  description: res.error ?? "Validation or permission error.",
                  tone: "danger",
                });
                return;
              }
              setImportGroupName("");
              setImportPhonesText("");
              setImportGroupOpen(false);
              toast({
                title: "Group created",
                description: `Created "${importGroupName.trim()}" with ${matchedIds.length} matched directory contact(s).`,
                tone: "success",
              });
              await refreshAll();
            } finally {
              setMutating(false);
            }
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="imp-group-name" className="text-xs font-medium text-foreground">
              New Group Name
            </label>
            <Input
              id="imp-group-name"
              autoFocus
              required
              value={importGroupName}
              onChange={(e) => setImportGroupName(e.target.value)}
              placeholder="e.g. Holiday Promo Segment"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="imp-group-phones" className="text-xs font-medium text-foreground">
              Phone Numbers (one per line or comma-separated)
            </label>
            <textarea
              id="imp-group-phones"
              rows={4}
              value={importPhonesText}
              onChange={(e) => setImportPhonesText(e.target.value)}
              placeholder="+14155550101&#10;+919845012345"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={mutating}
              onClick={() => setImportGroupOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!importGroupName.trim() || mutating}
            >
              {mutating ? "Creating..." : "Create Group"}
            </Button>
          </div>
        </form>
      </FormModal>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete "${deleteTarget?.name ?? "group"}"?`}
        description="This removes the group definition. Individual contacts remain in your directory."
        confirmLabel={mutating ? "Deleting..." : "Delete Group"}
        destructive
        onConfirm={async () => {
          if (!deleteTarget || mutating) return;
          setMutating(true);
          try {
            const res = await deleteContactGroupAction({
              groupId: deleteTarget.id,
            });
            if (!res.success) {
              toast({
                title: "Delete failed",
                description: res.error ?? "Permission denied.",
                tone: "danger",
              });
              return;
            }
            toast({
              title: `Deleted "${deleteTarget.name}"`,
              tone: "success",
            });
            await refreshAll();
          } finally {
            setMutating(false);
          }
        }}
      />
    </div>
  );
}
