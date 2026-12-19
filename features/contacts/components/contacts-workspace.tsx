"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Columns3,
  Download,
  Edit3,
  Eye,
  FolderPlus,
  Loader2,
  MessageSquare,
  Plus,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { ContactDetailsDrawer } from "./contact-details-drawer";
import { ContactFormModal } from "./contact-form-modal";
import { ContactImportModal } from "./contact-import-modal";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { ContactAvatar } from "@/components/shared/contact-avatar";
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
import { TagBadge } from "@/components/shared/tag-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import { triggerCsvDownload } from "@/lib/utils";
import { addContactsToGroupAction } from "@/features/contact-groups/actions/add-contacts-to-group.action";
import { bulkDeleteContactsAction } from "../actions/bulk-delete-contacts.action";
import { createContactAction } from "../actions/create-contact.action";
import { deleteContactAction } from "../actions/delete-contact.action";
import { exportContactsAction } from "../actions/export-contacts.action";
import { getContactByIdAction } from "../actions/get-contact-by-id.action";
import { importContactsAction } from "../actions/import-contacts.action";
import {
  addContactNoteAction,
  bulkAssignTagAction,
  updateContactAction,
} from "../actions/update-contact.action";
import { useContactsQuery } from "../hooks/use-contacts-query";
import {
  filterAndSortContacts,
  formatFullPhone,
  OPT_IN_LABEL,
} from "../services/contact.client.service";
import type { ContactSortField, PaginatedContactsResult } from "../types/contact.types";
import type { Contact, LeadStatus, OptInStatus } from "@/types/crm";

const PAGE_SIZE = 8;

export function ContactsWorkspace() {
  const router = useRouter();
  const { contacts, groups, conversations, campaigns } = useCrmState();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  const [optInFilter, setOptInFilter] = useState<"all" | OptInStatus>("all");
  const [leadStatusFilter, setLeadStatusFilter] = useState<"all" | LeadStatus>("all");
  const [groupFilter, setGroupFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [sortKey, setSortKey] = useState<ContactSortField>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [activeContactId, setActiveContactId] = useState<string | null>(null);
  const [detailedContact, setDetailedContact] = useState<Contact | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Contact[] | null>(null);

  const [bulkTagOpen, setBulkTagOpen] = useState(false);
  const [bulkTagValue, setBulkTagValue] = useState("");
  const [bulkGroupOpen, setBulkGroupOpen] = useState(false);
  const [bulkGroupId, setBulkGroupId] = useState("");
  const [mutating, setMutating] = useState(false);
  const [openingChatContactId, setOpeningChatContactId] = useState<string | null>(
    null
  );

  const initialBootstrapPage = useMemo<PaginatedContactsResult>(() => {
    const initialSorted = filterAndSortContacts(
      contacts,
      { search: "", optInFilter: "all", groupFilter: "all", tagFilter: "all" },
      "createdAt",
      "desc"
    );
    return {
      items: initialSorted.slice(0, PAGE_SIZE),
      total: contacts.length,
      page: 1,
      pageSize: PAGE_SIZE,
      totalPages: Math.max(1, Math.ceil(contacts.length / PAGE_SIZE)),
      stats: {
        total: contacts.length,
        active: contacts.filter((c) => c.leadStatus !== "inactive").length,
        optedIn: contacts.filter((c) => c.optInStatus === "opted_in").length,
        recentNew: contacts.filter((c) => c.createdAt >= "2026-11-15").length,
      },
    };
  }, [contacts]);

  const {
    data: pagedResult,
    loading: queryLoading,
    error: queryError,
    refetch,
  } = useContactsQuery(initialBootstrapPage, {
    page,
    pageSize: PAGE_SIZE,
    search: debouncedSearch,
    groupId: groupFilter,
    tag: tagFilter,
    optInStatus: optInFilter,
    leadStatus: leadStatusFilter,
    sortBy: sortKey,
    sortDir,
  });

  const groupsMap = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups]
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    contacts.forEach((c) => c.tags.forEach((t) => set.add(t)));
    pagedResult.items.forEach((c) => c.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [contacts, pagedResult.items]);

  const activeContact = useMemo(() => {
    if (!activeContactId) return null;
    if (detailedContact && detailedContact.id === activeContactId) {
      return detailedContact;
    }
    return (
      pagedResult.items.find((c) => c.id === activeContactId) ??
      contacts.find((c) => c.id === activeContactId) ??
      null
    );
  }, [activeContactId, detailedContact, pagedResult.items, contacts]);

  useEffect(() => {
    if (!activeContactId) return;
    let cancelled = false;
    void getContactByIdAction({ id: activeContactId }).then((res) => {
      if (!cancelled && res.success && res.data) {
        setDetailedContact(res.data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeContactId]);

  const pagedContacts = pagedResult.items;
  const kpis = pagedResult.stats;

  function handleSort(columnId: string) {
    const validCols: Record<string, ContactSortField> = {
      name: "name",
      createdAt: "createdAt",
      lastInteractionAt: "lastInteractionAt",
      optInStatus: "optInStatus",
      leadStatus: "leadStatus",
    };
    const key = validCols[columnId];
    if (!key) return;
    setPage(1);
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  function toggleColumn(colId: string) {
    setHiddenColumns((prev) =>
      prev.includes(colId) ? prev.filter((id) => id !== colId) : [...prev, colId]
    );
  }

  async function handleExport(contactIds?: string[]) {
    if (mutating) return;
    setMutating(true);
    try {
      const res = await exportContactsAction({
        ...(contactIds?.length ? { contactIds } : {}),
        search: debouncedSearch || undefined,
        groupId: groupFilter !== "all" ? groupFilter : undefined,
        tag: tagFilter !== "all" ? tagFilter : undefined,
        optInStatus: optInFilter !== "all" ? optInFilter : undefined,
        leadStatus: leadStatusFilter !== "all" ? leadStatusFilter : undefined,
      });
      if (!res.success || !res.data) {
        toast({
          title: "Export failed",
          description: res.error ?? "Permission denied or export error.",
          tone: "danger",
        });
        return;
      }
      triggerCsvDownload(res.data.fileName, res.data.csvContent);
      toast({
        title: `Exported ${res.data.count} contact(s)`,
        description: `Saved as ${res.data.fileName}.`,
        tone: "success",
      });
    } finally {
      setMutating(false);
    }
  }

  const refreshAll = async () => {
    await refetch();
    if (activeContactId) {
      const detail = await getContactByIdAction({ id: activeContactId });
      if (detail.success && detail.data) {
        setDetailedContact(detail.data);
      }
    }
    router.refresh();
  };

  const columns: DataTableColumn<Contact>[] = [
    {
      id: "name",
      header: "Contact Name",
      sortable: true,
      render: (c) => (
        <div className="flex items-center gap-2.5">
          <ContactAvatar name={c.name} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{c.name}</p>
            <p className="truncate text-[11px] text-tertiary">
              {[c.city, c.country].filter(Boolean).join(", ") || "—"}
            </p>
          </div>
        </div>
      ),
    },
    {
      id: "phone",
      header: "Phone Number",
      visible: !hiddenColumns.includes("phone"),
      render: (c) => (
        <span className="whitespace-nowrap font-mono text-[11.5px] text-foreground tabular-nums">
          {formatFullPhone(c.countryCode, c.phone)}
        </span>
      ),
    },
    {
      id: "email",
      header: "Email",
      visible: !hiddenColumns.includes("email"),
      render: (c) => (
        <span className="max-w-[180px] truncate block text-muted-foreground">
          {c.email || "—"}
        </span>
      ),
    },
    {
      id: "company",
      header: "Company",
      visible: !hiddenColumns.includes("company"),
      render: (c) => (
        <span className="whitespace-nowrap text-foreground">
          {c.company || "—"}
        </span>
      ),
    },
    {
      id: "tags",
      header: "Tags",
      visible: !hiddenColumns.includes("tags"),
      render: (c) => (
        <div className="flex flex-wrap gap-1 max-w-[160px]">
          {c.tags.length === 0 ? (
            <span className="text-tertiary">—</span>
          ) : (
            c.tags.slice(0, 2).map((t) => <TagBadge key={t} label={t} />)
          )}
          {c.tags.length > 2 ? (
            <span className="text-[11px] text-tertiary">
              +{c.tags.length - 2}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      id: "groups",
      header: "Groups",
      visible: !hiddenColumns.includes("groups"),
      render: (c) => {
        const names = c.groupIds
          .map((id) => groupsMap.get(id)?.name)
          .filter(Boolean);
        return (
          <span className="max-w-[140px] truncate block text-muted-foreground">
            {names.length > 0 ? names.join(", ") : "—"}
          </span>
        );
      },
    },
    {
      id: "optInStatus",
      header: "WhatsApp Opt-in",
      sortable: true,
      visible: !hiddenColumns.includes("optInStatus"),
      render: (c) => (
        <StatusBadge
          label={OPT_IN_LABEL[c.optInStatus]}
          tone={
            c.optInStatus === "opted_in"
              ? "success"
              : c.optInStatus === "pending"
                ? "warning"
                : "danger"
          }
        />
      ),
    },
    {
      id: "createdAt",
      header: "Created Date",
      sortable: true,
      visible: !hiddenColumns.includes("createdAt"),
      render: (c) => (
        <span className="whitespace-nowrap text-tertiary tabular-nums">
          {c.createdAt}
        </span>
      ),
    },
    {
      id: "lastInteractionAt",
      header: "Last Interaction",
      sortable: true,
      visible: !hiddenColumns.includes("lastInteractionAt"),
      render: (c) => (
        <span className="whitespace-nowrap text-muted-foreground tabular-nums">
          {c.lastInteractionAt}
        </span>
      ),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      render: (c) => (
        <div
          className="flex items-center justify-end gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setActiveContactId(c.id)}
            aria-label={`View ${c.name}`}
            className="h-7 w-7"
          >
            <Eye className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={openingChatContactId === c.id}
            onClick={async () => {
              setOpeningChatContactId(c.id);
              try {
                const convId =
                  await crmActions.openOrCreateServerConversationForContact(c.id);
                router.push(`/dashboard/inbox?conversationId=${convId}`);
                router.refresh();
              } catch (err) {
                toast({
                  tone: "danger",
                  title: "Could not open WhatsApp conversation",
                  description:
                    err instanceof Error
                      ? err.message
                      : "Unexpected error opening conversation.",
                });
              } finally {
                setOpeningChatContactId(null);
              }
            }}
            aria-label={`Open WhatsApp chat with ${c.name}`}
            className="h-7 w-7 text-primary"
          >
            {openingChatContactId === c.id ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <MessageSquare className="h-3.5 w-3.5" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setEditingContact(c);
              setFormOpen(true);
            }}
            aria-label={`Edit ${c.name}`}
            className="h-7 w-7"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setDeleteTarget([c])}
            aria-label={`Delete ${c.name}`}
            className="h-7 w-7 text-danger hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const toggleableColumns = [
    { id: "phone", label: "Phone Number" },
    { id: "email", label: "Email" },
    { id: "company", label: "Company" },
    { id: "tags", label: "Tags" },
    { id: "groups", label: "Groups" },
    { id: "optInStatus", label: "WhatsApp Opt-in" },
    { id: "createdAt", label: "Created Date" },
    { id: "lastInteractionAt", label: "Last Interaction" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contacts"
        description="Manage your customers, leads and WhatsApp communication directory."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setImportOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5 text-tertiary" />
              <span>Import Contacts</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={mutating}
              onClick={() => void handleExport()}
              className="h-8 gap-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5 text-tertiary" />
              <span>Export Contacts</span>
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingContact(null);
                setFormOpen(true);
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Contact</span>
            </Button>
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard
          label="Total Contacts"
          value={kpis.total}
          helperText="Full customer directory"
          icon={Users}
        />
        <StatsCard
          label="Active Contacts"
          value={kpis.active}
          helperText="Engaged leads & customers"
          icon={CheckCircle2}
          tone="success"
        />
        <StatsCard
          label="New Contacts"
          value={kpis.recentNew}
          helperText="Added in last 14 days"
          icon={UserPlus}
        />
        <StatsCard
          label="Opted-in Contacts"
          value={kpis.optedIn}
          helperText="Verified WhatsApp consent"
          icon={ShieldCheck}
          tone="success"
        />
      </div>

      {queryError ? (
        <div className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {queryError}
        </div>
      ) : null}

      {/* Contacts Table */}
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
                placeholder="Search name, phone, email, or company..."
                ariaLabel="Search contacts"
                className="w-full sm:w-64"
              />
              <FilterDropdown
                label="Opt-in"
                value={optInFilter}
                onChange={(v) => {
                  setOptInFilter(v as "all" | OptInStatus);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All" },
                  { value: "opted_in", label: "Opted In" },
                  { value: "pending", label: "Pending" },
                  { value: "opted_out", label: "Opted Out" },
                ]}
              />
              <FilterDropdown
                label="Status"
                value={leadStatusFilter}
                onChange={(v) => {
                  setLeadStatusFilter(v as "all" | LeadStatus);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All" },
                  { value: "new", label: "New" },
                  { value: "qualified", label: "Qualified" },
                  { value: "negotiation", label: "Negotiation" },
                  { value: "customer", label: "Customer" },
                  { value: "inactive", label: "Inactive" },
                ]}
              />
              <FilterDropdown
                label="Group"
                value={groupFilter}
                onChange={(v) => {
                  setGroupFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All" },
                  ...groups
                    .filter((g) => g.type === "static")
                    .map((g) => ({ value: g.id, label: g.name })),
                ]}
              />
              <FilterDropdown
                label="Tag"
                value={tagFilter}
                onChange={(v) => {
                  setTagFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All" },
                  ...allTags.map((t) => ({ value: t, label: t })),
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
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                    <Columns3 className="h-3.5 w-3.5 text-tertiary" />
                    <span>Columns</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuLabel className="text-[11px] text-tertiary">
                    Toggle columns
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {toggleableColumns.map((col) => {
                    const visible = !hiddenColumns.includes(col.id);
                    return (
                      <DropdownMenuItem
                        key={col.id}
                        onClick={() => toggleColumn(col.id)}
                        className="justify-between text-xs"
                      >
                        <span>{col.label}</span>
                        <span className="text-[11px] text-primary">
                          {visible ? "On" : "Off"}
                        </span>
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          }
          bulkBar={
            selectedIds.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary-light/50 px-3 py-2 text-xs">
                <span className="font-medium text-foreground">
                  {selectedIds.length} contact(s) selected
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={mutating}
                    onClick={() => setBulkGroupOpen(true)}
                    className="h-7 gap-1 bg-card text-xs"
                  >
                    <FolderPlus className="h-3 w-3" />
                    Add to Group
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={mutating}
                    onClick={() => setBulkTagOpen(true)}
                    className="h-7 gap-1 bg-card text-xs"
                  >
                    <Tag className="h-3 w-3" />
                    Assign Tag
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={mutating}
                    onClick={() => void handleExport(selectedIds)}
                    className="h-7 gap-1 bg-card text-xs"
                  >
                    <Download className="h-3 w-3" />
                    Export
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={mutating}
                    onClick={() =>
                      setDeleteTarget(
                        pagedContacts.filter((c) => selectedIds.includes(c.id))
                      )
                    }
                    className="h-7 gap-1 text-xs"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </Button>
                </div>
              </div>
            ) : null
          }
        />

        <DataTable
          rows={pagedContacts}
          columns={columns}
          getRowId={(c) => c.id}
          selectable
          selectedIds={selectedIds}
          onToggleRow={(id) =>
            setSelectedIds((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            )
          }
          onToggleAll={() => {
            const pageIds = pagedContacts.map((c) => c.id);
            const allChecked = pageIds.every((id) => selectedIds.includes(id));
            setSelectedIds((prev) =>
              allChecked
                ? prev.filter((id) => !pageIds.includes(id))
                : Array.from(new Set([...prev, ...pageIds]))
            );
          }}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleSort}
          onRowClick={(c) => setActiveContactId(c.id)}
          ariaLabel="Contacts directory table"
          emptyState={
            <EmptyState
              icon={Users}
              title="No contacts found"
              description="Try clearing your search or filters, or add a new contact to your directory."
              badgeText="Empty Directory"
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setOptInFilter("all");
                    setLeadStatusFilter("all");
                    setGroupFilter("all");
                    setTagFilter("all");
                    setPage(1);
                  }}
                >
                  Reset Filters
                </Button>
              }
            />
          }
        />

        <Pagination
          page={pagedResult.page}
          pageSize={PAGE_SIZE}
          totalItems={pagedResult.total}
          onPageChange={setPage}
        />
      </Card>

      {/* Add / Edit Modal */}
      <ContactFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        editingContact={editingContact}
        existingContacts={contacts}
        groups={groups}
        onSubmitContact={async (values) => {
          if (editingContact) {
            const res = await updateContactAction({
              id: editingContact.id,
              name: values.name,
              countryCode: values.countryCode,
              phone: values.phone,
              email: values.email,
              company: values.company,
              city: values.city,
              country: values.country,
              tagsText: values.tagsText,
              groupIds: values.groupIds,
              optInStatus: values.optInStatus,
              optInSource: values.optInSource,
            });
            if (res.success) {
              toast({
                title: "Contact updated",
                description: `${values.name} has been saved.`,
                tone: "success",
              });
              await refreshAll();
            }
            return res;
          }

          const res = await createContactAction(values);
          if (res.success) {
            toast({
              title: "Contact created",
              description: `${values.name} added to directory.`,
              tone: "success",
            });
            await refreshAll();
          }
          return res;
        }}
      />

      {/* CSV Import Modal */}
      <ContactImportModal
        open={importOpen}
        onOpenChange={setImportOpen}
        existingContacts={contacts}
        onConfirmImport={async (payload) => {
          const res = await importContactsAction(payload);
          if (res.success && res.data) {
            toast({
              title: `Imported ${res.data.importedRows} contact(s)`,
              description: `${res.data.skippedRows} skipped, ${res.data.failedRows} failed. New imports start with Pending consent.`,
              tone: "success",
            });
            await refreshAll();
          }
          return res;
        }}
      />

      {/* Contact Details Drawer */}
      <ContactDetailsDrawer
        contact={activeContact}
        open={Boolean(activeContact)}
        onOpenChange={(open) => {
          if (!open) {
            setActiveContactId(null);
            setDetailedContact(null);
          }
        }}
        groups={groups}
        conversations={conversations}
        campaigns={campaigns}
        onEdit={(c) => {
          setEditingContact(c);
          setFormOpen(true);
        }}
        onDeleteRequest={(c) => setDeleteTarget([c])}
        onAddTag={async (cid, tag) => {
          const res = await bulkAssignTagAction({ contactIds: [cid], tagName: tag });
          if (!res.success) {
            toast({
              title: "Could not add tag",
              description: res.error ?? "Permission denied.",
              tone: "danger",
            });
            return;
          }
          toast({ title: `Tag "${tag}" added`, tone: "success" });
          await refreshAll();
        }}
        onRemoveTag={async (cid, tag) => {
          const target = activeContact?.id === cid ? activeContact : contacts.find((c) => c.id === cid);
          if (!target) return;
          const res = await updateContactAction({
            id: cid,
            tags: target.tags.filter((t) => t !== tag),
          });
          if (!res.success) {
            toast({
              title: "Could not remove tag",
              description: res.error ?? "Permission denied.",
              tone: "danger",
            });
            return;
          }
          await refreshAll();
        }}
        onAddToGroup={async (cid, gid) => {
          const res = await addContactsToGroupAction({
            groupId: gid,
            contactIds: [cid],
          });
          if (!res.success) {
            toast({
              title: "Could not add to group",
              description: res.error ?? "Permission denied.",
              tone: "danger",
            });
            return;
          }
          toast({ title: "Added to group", tone: "success" });
          await refreshAll();
        }}
        onAddNote={async (cid, content) => {
          const res = await addContactNoteAction({ contactId: cid, content });
          if (!res.success) {
            toast({
              title: "Could not save note",
              description: res.error ?? "Permission denied.",
              tone: "danger",
            });
            return;
          }
          toast({ title: "Note saved", tone: "success" });
          await refreshAll();
        }}
      />

      {/* Delete Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={
          deleteTarget && deleteTarget.length > 1
            ? `Delete ${deleteTarget.length} contacts?`
            : `Delete ${deleteTarget?.[0]?.name ?? "contact"}?`
        }
        description="This soft-deletes the selected contact(s) from your organization directory and removes static group memberships."
        confirmLabel={mutating ? "Deleting..." : "Delete"}
        destructive
        onConfirm={async () => {
          if (!deleteTarget || mutating) return;
          setMutating(true);
          try {
            const ids = deleteTarget.map((c) => c.id);
            const res =
              ids.length === 1
                ? await deleteContactAction({ id: ids[0] })
                : await bulkDeleteContactsAction({ contactIds: ids });
            if (!res.success) {
              toast({
                title: "Delete failed",
                description: res.error ?? "Permission denied.",
                tone: "danger",
              });
              return;
            }
            setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
            if (activeContactId && ids.includes(activeContactId)) {
              setActiveContactId(null);
            }
            toast({
              title: `Deleted ${res.data?.count ?? ids.length} contact(s)`,
              tone: "success",
            });
            await refreshAll();
          } finally {
            setMutating(false);
          }
        }}
      />

      {/* Bulk Tag Modal */}
      <FormModal
        open={bulkTagOpen}
        onOpenChange={setBulkTagOpen}
        title="Assign Tag to Selected Contacts"
        description={`Apply a tag across ${selectedIds.length} selected contact(s).`}
        maxWidthClass="max-w-sm"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!bulkTagValue.trim() || mutating) return;
            setMutating(true);
            try {
              const res = await bulkAssignTagAction({
                contactIds: selectedIds,
                tagName: bulkTagValue.trim(),
              });
              if (!res.success) {
                toast({
                  title: "Failed to assign tag",
                  description: res.error ?? "Permission denied.",
                  tone: "danger",
                });
                return;
              }
              toast({
                title: `Assigned "${bulkTagValue.trim()}" to ${res.data?.assignedCount ?? selectedIds.length} contact(s)`,
                tone: "success",
              });
              setBulkTagValue("");
              setBulkTagOpen(false);
              await refreshAll();
            } finally {
              setMutating(false);
            }
          }}
          className="space-y-4"
        >
          <Input
            autoFocus
            value={bulkTagValue}
            onChange={(e) => setBulkTagValue(e.target.value)}
            placeholder="e.g. Q4-Promo"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={mutating}
              onClick={() => setBulkTagOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!bulkTagValue.trim() || mutating}
            >
              {mutating ? "Applying..." : "Apply Tag"}
            </Button>
          </div>
        </form>
      </FormModal>

      {/* Bulk Group Modal */}
      <FormModal
        open={bulkGroupOpen}
        onOpenChange={setBulkGroupOpen}
        title="Add Selected Contacts to Group"
        description={`Choose a static group for ${selectedIds.length} selected contact(s).`}
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <Select
            value={bulkGroupId}
            onChange={(e) => setBulkGroupId(e.target.value)}
          >
            <option value="">Select static group...</option>
            {groups
              .filter((g) => g.type === "static")
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
          </Select>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={mutating}
              onClick={() => setBulkGroupOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!bulkGroupId || mutating}
              onClick={async () => {
                if (!bulkGroupId || mutating) return;
                setMutating(true);
                try {
                  const res = await addContactsToGroupAction({
                    groupId: bulkGroupId,
                    contactIds: selectedIds,
                  });
                  if (!res.success) {
                    toast({
                      title: "Could not assign group",
                      description: res.error ?? "Permission denied.",
                      tone: "danger",
                    });
                    return;
                  }
                  toast({
                    title: `Added ${res.data?.added ?? selectedIds.length} contact(s) to group`,
                    tone: "success",
                  });
                  setBulkGroupId("");
                  setBulkGroupOpen(false);
                  await refreshAll();
                } finally {
                  setMutating(false);
                }
              }}
            >
              {mutating ? "Adding..." : "Add to Group"}
            </Button>
          </div>
        </div>
      </FormModal>
    </div>
  );
}
