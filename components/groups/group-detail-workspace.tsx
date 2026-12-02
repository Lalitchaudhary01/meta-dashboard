"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Edit3,
  Megaphone,
  Plus,
  Trash2,
  TrendingUp,
  UserMinus,
  Users,
} from "lucide-react";
import { GroupFormModal } from "@/components/groups/group-form-modal";
import { SegmentBuilder } from "@/components/groups/segment-builder";
import { ActivityTimeline } from "@/components/shared/activity-timeline";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { ContactAvatar } from "@/components/shared/contact-avatar";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { FormModal } from "@/components/shared/form-modal";
import { PageHeader } from "@/components/shared/page-header";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { TagBadge } from "@/components/shared/tag-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import {
  buildContactsCsv,
  formatFullPhone,
  OPT_IN_LABEL,
  triggerCsvDownload,
} from "@/services/contacts.service";
import { resolveGroupMembers } from "@/services/groups.service";
import type { Contact, SegmentDefinition } from "@/types/crm";

interface GroupDetailWorkspaceProps {
  groupId: string;
}

export function GroupDetailWorkspace({ groupId }: GroupDetailWorkspaceProps) {
  const router = useRouter();
  const { contacts, groups } = useCrmState();
  const { toast } = useToast();

  const group = useMemo(
    () => groups.find((g) => g.id === groupId) ?? null,
    [groups, groupId]
  );

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [addContactsOpen, setAddContactsOpen] = useState(false);
  const [contactsToAdd, setContactsToAdd] = useState<string[]>([]);
  const [draftSegment, setDraftSegment] = useState<SegmentDefinition | null>(
    null
  );

  const members = useMemo(
    () => (group ? resolveGroupMembers(group, contacts) : []),
    [group, contacts]
  );

  if (!group) {
    return (
      <EmptyState
        title="Group not found"
        description="This contact group may have been deleted."
        badgeText="Not Found"
        action={
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/groups">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Contact Groups
            </Link>
          </Button>
        }
      />
    );
  }

  const nonMembers = contacts.filter(
    (c) => !members.some((m) => m.id === c.id)
  );
  const activeSegment = draftSegment ??
    group.segment ?? {
      combinator: "AND",
      conditions: [],
    };

  const columns: DataTableColumn<Contact>[] = [
    {
      id: "name",
      header: "Contact",
      render: (c) => (
        <div className="flex items-center gap-2.5">
          <ContactAvatar name={c.name} size="sm" />
          <div>
            <p className="font-medium text-foreground">{c.name}</p>
            <p className="text-[11px] text-tertiary">{c.company || "—"}</p>
          </div>
        </div>
      ),
    },
    {
      id: "phone",
      header: "Phone",
      render: (c) => (
        <span className="font-mono text-[11.5px] tabular-nums">
          {formatFullPhone(c.countryCode, c.phone)}
        </span>
      ),
    },
    {
      id: "location",
      header: "Location",
      render: (c) => (
        <span className="text-muted-foreground">
          {[c.city, c.country].filter(Boolean).join(", ") || "—"}
        </span>
      ),
    },
    {
      id: "optIn",
      header: "Opt-in Status",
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
      id: "actions",
      header: "Actions",
      align: "right",
      render: (c) =>
        group.type === "static" ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              crmActions.removeMemberFromGroup(group.id, c.id);
              toast({
                title: `Removed ${c.name} from ${group.name}`,
                tone: "info",
              });
            }}
            className="h-7 gap-1 text-xs text-muted-foreground hover:text-danger"
          >
            <UserMinus className="h-3.5 w-3.5" />
            Remove
          </Button>
        ) : (
          <span className="text-[11px] text-tertiary">Auto-matched</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-xs">
          <Link href="/dashboard/groups">
            <ArrowLeft className="h-3.5 w-3.5" />
            All Groups
          </Link>
        </Button>
      </div>

      <PageHeader
        title={group.name}
        description={group.description}
        badge={
          <StatusBadge
            label={group.type === "dynamic" ? "Dynamic Segment" : "Static Group"}
            tone={group.type === "dynamic" ? "info" : "success"}
          />
        }
        actions={
          <>
            {group.type === "static" ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setContactsToAdd([]);
                  setAddContactsOpen(true);
                }}
                className="h-8 gap-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Contacts
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
              className="h-8 gap-1.5 text-xs"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Group
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                triggerCsvDownload(
                  `${group.name.toLowerCase().replace(/\s+/g, "-")}-members.csv`,
                  buildContactsCsv(members)
                );
                toast({
                  title: `Exported ${members.length} member(s)`,
                  tone: "success",
                });
              }}
              className="h-8 gap-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Export Members
            </Button>
            <Button
              size="sm"
              onClick={() =>
                router.push(`/dashboard/campaigns?groupId=${group.id}`)
              }
              className="h-8 gap-1.5 text-xs"
            >
              <Megaphone className="h-3.5 w-3.5" />
              Create Campaign
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDeleteOpen(true)}
              aria-label="Delete group"
              className="h-8 w-8 text-danger hover:text-danger"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </>
        }
      />

      {/* Group KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatsCard
          label="Total Members"
          value={members.length}
          helperText={
            group.type === "dynamic"
              ? "Calculated live from segment rules"
              : "Manually curated contacts"
          }
          icon={Users}
          tone="success"
        />
        <StatsCard
          label="Member Growth"
          value={`+${group.growthPercent.toFixed(1)}%`}
          helperText="30-day audience growth"
          icon={TrendingUp}
        />
        <StatsCard
          label="Opted-in Eligible"
          value={members.filter((m) => m.optInStatus === "opted_in").length}
          helperText="Eligible for WhatsApp campaigns"
          icon={Megaphone}
          tone="success"
        />
      </div>

      {/* Dynamic segment editor if dynamic */}
      {group.type === "dynamic" ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <CardTitle>Dynamic Segmentation Rules</CardTitle>
            {draftSegment ? (
              <Button
                size="sm"
                onClick={() => {
                  crmActions.updateGroup(group.id, { segment: draftSegment });
                  setDraftSegment(null);
                  toast({
                    title: "Dynamic segment rules saved",
                    tone: "success",
                  });
                }}
                className="h-7 text-xs"
              >
                Save Segment
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            <SegmentBuilder
              value={activeSegment}
              onChange={setDraftSegment}
              contacts={contacts}
            />
          </CardContent>
        </Card>
      ) : null}

      {/* Main grid: Members Table + Metadata/Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Group Members ({members.length})</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            <DataTable
              rows={members}
              columns={columns}
              getRowId={(c) => c.id}
              ariaLabel="Group members table"
              emptyState={
                <EmptyState
                  title="No members in this group yet"
                  description={
                    group.type === "static"
                      ? "Add contacts from your directory to build this audience."
                      : "Adjust your segment conditions above to match contacts."
                  }
                  badgeText="Empty Audience"
                />
              }
            />
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Group Details & Tags</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Created by</span>
                <span className="font-medium text-foreground">
                  {group.createdBy}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Created date</span>
                <span className="text-foreground tabular-nums">
                  {group.createdAt}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Last updated</span>
                <span className="text-foreground tabular-nums">
                  {group.updatedAt}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-2">
                {group.tags.map((tag) => (
                  <TagBadge key={tag} label={tag} />
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Group Activity</CardTitle>
            </CardHeader>
            <CardContent>
              <ActivityTimeline items={group.activities} />
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Edit Modal */}
      <GroupFormModal
        open={editOpen}
        onOpenChange={setEditOpen}
        editingGroup={group}
        contacts={contacts}
        onSaveGroup={(payload) => {
          crmActions.updateGroup(group.id, payload);
          toast({ title: "Group updated", tone: "success" });
        }}
      />

      {/* Add Contacts Modal */}
      <FormModal
        open={addContactsOpen}
        onOpenChange={setAddContactsOpen}
        title={`Add Contacts to ${group.name}`}
        description="Select directory contacts to include in this static group."
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3">
          {nonMembers.length === 0 ? (
            <p className="py-4 text-xs text-muted-foreground">
              All directory contacts are already members of this group.
            </p>
          ) : (
            <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {nonMembers.map((c) => {
                const checked = contactsToAdd.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-accent/50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() =>
                          setContactsToAdd((prev) =>
                            checked
                              ? prev.filter((id) => id !== c.id)
                              : [...prev, c.id]
                          )
                        }
                        ariaLabel={`Add ${c.name}`}
                      />
                      <span className="font-medium text-foreground">
                        {c.name}
                      </span>
                    </span>
                    <span className="text-[11px] text-tertiary">
                      {OPT_IN_LABEL[c.optInStatus]}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAddContactsOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={contactsToAdd.length === 0}
              onClick={() => {
                crmActions.addMembersToGroup(group.id, contactsToAdd);
                toast({
                  title: `Added ${contactsToAdd.length} member(s)`,
                  tone: "success",
                });
                setAddContactsOpen(false);
              }}
            >
              Add Selected
            </Button>
          </div>
        </div>
      </FormModal>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete "${group.name}"?`}
        description="This removes the group while keeping individual contacts intact."
        confirmLabel="Delete Group"
        destructive
        onConfirm={() => {
          crmActions.deleteGroup(group.id);
          toast({ title: `Deleted "${group.name}"`, tone: "info" });
          router.push("/dashboard/groups");
        }}
      />
    </div>
  );
}

