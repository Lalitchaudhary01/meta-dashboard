"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Columns3,
  Download,
  Edit3,
  Eye,
  FolderPlus,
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
import { ContactDetailsDrawer } from "@/components/contacts/contact-details-drawer";
import { ContactFormModal } from "@/components/contacts/contact-form-modal";
import { ContactImportModal } from "@/components/contacts/contact-import-modal";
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
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import {
  buildContactsCsv,
  filterAndSortContacts,
  formatFullPhone,
  OPT_IN_LABEL,
  triggerCsvDownload,
  type ContactSortKey,
} from "@/services/contacts.service";
import type { Contact, OptInStatus } from "@/types/crm";

const PAGE_SIZE = 8;

export function ContactsWorkspace() {
  const router = useRouter();
  const { contacts, groups, conversations, campaigns } = useCrmState();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [optInFilter, setOptInFilter] = useState<"all" | OptInStatus>("all");
  const [groupFilter, setGroupFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [sortKey, setSortKey] = useState<ContactSortKey>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hiddenColumns, setHiddenColumns] = useState<string[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [activeContactId, setActiveContactId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Contact[] | null>(null);

  const [bulkTagOpen, setBulkTagOpen] = useState(false);
  const [bulkTagValue, setBulkTagValue] = useState("");
  const [bulkGroupOpen, setBulkGroupOpen] = useState(false);
  const [bulkGroupId, setBulkGroupId] = useState("");

  const groupsMap = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups]
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    contacts.forEach((c) => c.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [contacts]);

  const filteredContacts = useMemo(
    () =>
      filterAndSortContacts(
        contacts,
        { search, optInFilter, groupFilter, tagFilter },
        sortKey,
        sortDir
      ),
    [contacts, search, optInFilter, groupFilter, tagFilter, sortKey, sortDir]
  );

  const totalPages = Math.max(1, Math.ceil(filteredContacts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedContacts = filteredContacts.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const activeContact = useMemo(
    () => contacts.find((c) => c.id === activeContactId) ?? null,
    [contacts, activeContactId]
  );

  const kpis = useMemo(() => {
    const active = contacts.filter((c) => c.leadStatus !== "inactive").length;
    const recentNew = contacts.filter((c) => c.createdAt >= "2026-11-15").length;
    const optedIn = contacts.filter((c) => c.optInStatus === "opted_in").length;
    return {
      total: contacts.length,
      active,
      recentNew,
      optedIn,
    };
  }, [contacts]);

  function handleSort(columnId: string) {
    const key = columnId as ContactSortKey;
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

  function handleExport(target: readonly Contact[]) {
    triggerCsvDownload("connectflow-contacts.csv", buildContactsCsv(target));
    toast({
      title: `Exported ${target.length} contact(s)`,
      description: "Saved as connectflow-contacts.csv.",
      tone: "success",
    });
  }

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
      sortable: true,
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
            onClick={() => {
              const convId = crmActions.openOrCreateConversationForContact(c.id);
              router.push(`/dashboard/inbox?conversationId=${convId}`);
            }}
            aria-label={`Open WhatsApp chat with ${c.name}`}
            className="h-7 w-7 text-primary"
          >
            <MessageSquare className="h-3.5 w-3.5" />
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
              onClick={() => handleExport(filteredContacts)}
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
                    onClick={() => setBulkGroupOpen(true)}
                    className="h-7 gap-1 bg-card text-xs"
                  >
                    <FolderPlus className="h-3 w-3" />
                    Add to Group
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setBulkTagOpen(true)}
                    className="h-7 gap-1 bg-card text-xs"
                  >
                    <Tag className="h-3 w-3" />
                    Assign Tag
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const selected = contacts.filter((c) =>
                        selectedIds.includes(c.id)
                      );
                      handleExport(selected);
                    }}
                    className="h-7 gap-1 bg-card text-xs"
                  >
                    <Download className="h-3 w-3" />
                    Export
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() =>
                      setDeleteTarget(
                        contacts.filter((c) => selectedIds.includes(c.id))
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
                    setGroupFilter("all");
                    setTagFilter("all");
                  }}
                >
                  Reset Filters
                </Button>
              }
            />
          }
        />

        <Pagination
          page={safePage}
          pageSize={PAGE_SIZE}
          totalItems={filteredContacts.length}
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
        onSubmitContact={(values) => {
          const tags = values.tagsText
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);

          if (editingContact) {
            crmActions.updateContact(editingContact.id, {
              name: values.name,
              countryCode: values.countryCode,
              phone: values.phone,
              email: values.email,
              company: values.company,
              city: values.city,
              country: values.country,
              tags,
              groupIds: values.groupIds,
              optInStatus: values.optInStatus,
              optInSource: values.optInSource,
            });
            toast({
              title: "Contact updated",
              description: `${values.name} has been saved.`,
              tone: "success",
            });
          } else {
            crmActions.addContact({
              name: values.name,
              countryCode: values.countryCode,
              phone: values.phone,
              email: values.email,
              company: values.company,
              city: values.city,
              country: values.country,
              tags,
              groupIds: values.groupIds,
              optInStatus: values.optInStatus,
              optInSource: values.optInSource,
              leadStatus: "new",
              initialNote: values.notes || undefined,
            });
            toast({
              title: "Contact created",
              description: `${values.name} added to directory.`,
              tone: "success",
            });
          }
        }}
      />

      {/* CSV Import Modal */}
      <ContactImportModal
        open={importOpen}
        onOpenChange={setImportOpen}
        existingContacts={contacts}
        onConfirmImport={(batch) => {
          const count = crmActions.importContactsBatch(batch);
          toast({
            title: `Imported ${count} contact(s)`,
            description: "All imported records were set to Pending Consent.",
            tone: "success",
          });
        }}
      />

      {/* Contact Details Drawer */}
      <ContactDetailsDrawer
        contact={activeContact}
        open={Boolean(activeContact)}
        onOpenChange={(open) => {
          if (!open) setActiveContactId(null);
        }}
        groups={groups}
        conversations={conversations}
        campaigns={campaigns}
        onEdit={(c) => {
          setEditingContact(c);
          setFormOpen(true);
        }}
        onDeleteRequest={(c) => setDeleteTarget([c])}
        onAddTag={(cid, tag) => {
          crmActions.bulkAssignTag([cid], tag);
          toast({ title: `Tag "${tag}" added`, tone: "success" });
        }}
        onRemoveTag={(cid, tag) => {
          const target = contacts.find((c) => c.id === cid);
          if (!target) return;
          crmActions.updateContact(cid, {
            tags: target.tags.filter((t) => t !== tag),
          });
        }}
        onAddToGroup={(cid, gid) => {
          crmActions.bulkAddToGroup([cid], gid);
          toast({ title: "Added to group", tone: "success" });
        }}
        onAddNote={(cid, content) => {
          crmActions.addContactNote(cid, content);
          toast({ title: "Note saved", tone: "success" });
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
        description="This removes the selected contact(s) from your demo directory and static groups."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (!deleteTarget) return;
          const ids = deleteTarget.map((c) => c.id);
          crmActions.deleteContacts(ids);
          setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
          if (activeContactId && ids.includes(activeContactId)) {
            setActiveContactId(null);
          }
          toast({
            title: `Deleted ${ids.length} contact(s)`,
            tone: "info",
          });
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
          onSubmit={(e) => {
            e.preventDefault();
            if (!bulkTagValue.trim()) return;
            crmActions.bulkAssignTag(selectedIds, bulkTagValue.trim());
            toast({
              title: `Assigned "${bulkTagValue.trim()}" to ${selectedIds.length} contact(s)`,
              tone: "success",
            });
            setBulkTagValue("");
            setBulkTagOpen(false);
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
              onClick={() => setBulkTagOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={!bulkTagValue.trim()}>
              Apply Tag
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
              onClick={() => setBulkGroupOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!bulkGroupId}
              onClick={() => {
                if (!bulkGroupId) return;
                crmActions.bulkAddToGroup(selectedIds, bulkGroupId);
                toast({
                  title: `Added ${selectedIds.length} contact(s) to group`,
                  tone: "success",
                });
                setBulkGroupId("");
                setBulkGroupOpen(false);
              }}
            >
              Add to Group
            </Button>
          </div>
        </div>
      </FormModal>
    </div>
  );
}

