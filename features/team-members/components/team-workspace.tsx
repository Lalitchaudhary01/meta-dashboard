"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Clock,
  MoreHorizontal,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";

import { ContactAvatar } from "@/components/shared/contact-avatar";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { DataTableToolbar } from "@/components/shared/data-table-toolbar";
import { EmptyState } from "@/components/shared/empty-state";
import { ExportButton } from "@/components/shared/export-button";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { SearchInput } from "@/components/shared/search-input";
import { StatsCard } from "@/components/shared/stats-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { InviteMemberModal } from "./invite-member-modal";
import { MemberDetailsDrawer } from "./member-details-drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select } from "@/components/ui/select";
import { useCrmState } from "@/lib/crm-store";
import { formatNumber } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import {
  bulkUpdateMemberRoleAction,
  inviteMemberAction,
  removeMemberAction,
  resendInvitationAction,
  updateMemberAction,
} from "../actions/team.action";
import { buildTeamMembersCsv } from "../services/team.service";
import { triggerCsvDownload } from "@/lib/utils";
import type { MemberStatus, TeamMember } from "@/types/admin";

const PAGE_SIZE = 8;

function statusTone(
  status: MemberStatus
): "success" | "warning" | "danger" | "info" | "neutral" {
  switch (status) {
    case "Active":
      return "success";
    case "Invited":
    case "Pending":
      return "warning";
    case "Suspended":
      return "danger";
    case "Inactive":
      return "neutral";
  }
}

export function TeamWorkspace() {
  const router = useRouter();
  const { teamMembers, roles } = useCrmState();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [sortKey, setSortKey] = useState("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const defaultAgentRoleId =
    roles.find((r) => r.name.toUpperCase() === "AGENT")?.id ?? roles[0]?.id ?? "";
  const [bulkRoleId, setBulkRoleId] = useState(defaultAgentRoleId);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [activeMemberId, setActiveMemberId] = useState<string | null>(null);
  const [mutating, setMutating] = useState(false);

  const activeMember = useMemo(
    () => teamMembers.find((m) => m.id === activeMemberId) ?? null,
    [teamMembers, activeMemberId]
  );

  const kpis = useMemo(() => {
    const active = teamMembers.filter((m) => m.status === "Active").length;
    const pending = teamMembers.filter(
      (m) => m.status === "Invited" || m.status === "Pending"
    ).length;
    const inactive = teamMembers.filter(
      (m) => m.status === "Inactive" || m.status === "Suspended"
    ).length;
    return {
      total: teamMembers.length,
      active,
      pending,
      inactive,
    };
  }, [teamMembers]);

  const roleOptions = useMemo(
    () => [
      { label: "All roles", value: "all" },
      ...roles.map((r) => ({ label: r.name, value: r.id })),
    ],
    [roles]
  );

  const statusOptions = [
    { label: "All statuses", value: "all" },
    { label: "Active", value: "Active" },
    { label: "Invited", value: "Invited" },
    { label: "Pending", value: "Pending" },
    { label: "Suspended", value: "Suspended" },
    { label: "Inactive", value: "Inactive" },
  ];

  const departmentOptions = [
    { label: "All departments", value: "all" },
    { label: "Support", value: "Support" },
    { label: "Sales", value: "Sales" },
    { label: "Marketing", value: "Marketing" },
    { label: "Operations", value: "Operations" },
    { label: "Engineering", value: "Engineering" },
  ];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = teamMembers.filter((member) => {
      if (roleFilter !== "all" && member.roleId !== roleFilter) return false;
      if (statusFilter !== "all" && member.status !== statusFilter) return false;
      if (
        departmentFilter !== "all" &&
        member.department !== departmentFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        member.name.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q) ||
        member.roleName.toLowerCase().includes(q) ||
        member.department.toLowerCase().includes(q)
      );
    });

    const sorted = [...list].sort((a, b) => {
      const factor = sortDir === "asc" ? 1 : -1;
      switch (sortKey) {
        case "assignedConversations":
          return (a.assignedConversations - b.assignedConversations) * factor;
        case "roleName":
          return a.roleName.localeCompare(b.roleName) * factor;
        case "status":
          return a.status.localeCompare(b.status) * factor;
        case "joinedDate":
          return a.joinedDate.localeCompare(b.joinedDate) * factor;
        default:
          return a.name.localeCompare(b.name) * factor;
      }
    });

    return sorted;
  }, [
    teamMembers,
    search,
    roleFilter,
    statusFilter,
    departmentFilter,
    sortKey,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const hasFilters =
    Boolean(search.trim()) ||
    roleFilter !== "all" ||
    statusFilter !== "all" ||
    departmentFilter !== "all";

  const resetFilters = () => {
    setSearch("");
    setRoleFilter("all");
    setStatusFilter("all");
    setDepartmentFilter("all");
    setPage(1);
  };

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const handleExport = () => {
    const csv = buildTeamMembersCsv(filtered);
    triggerCsvDownload("connectflow-team-members.csv", csv);
    toast({
      title: "Team members exported",
      description: `Downloaded ${filtered.length} member records as CSV.`,
      tone: "success",
    });
  };

  const handleBulkRoleUpdate = async () => {
    if (selectedIds.length === 0 || mutating) return;
    const effectiveRoleId = bulkRoleId || defaultAgentRoleId;
    const targetRole = roles.find((r) => r.id === effectiveRoleId);
    if (!targetRole) return;
    const eligibleIds = selectedIds.filter((id) => {
      if (id.startsWith("inv:")) return false;
      const m = teamMembers.find((item) => item.id === id);
      return m && !m.isCurrentUser;
    });

    if (eligibleIds.length === 0) {
      toast({
        title: "Self-role change skipped",
        description: "Select other active members to update roles in bulk.",
        tone: "info",
      });
      return;
    }

    setMutating(true);
    try {
      const res = await bulkUpdateMemberRoleAction({
        memberIds: eligibleIds,
        roleId: targetRole.id,
      });
      if (!res.success) {
        toast({
          title: "Bulk role update failed",
          description: res.error ?? "Permission denied or invalid role.",
          tone: "danger",
        });
        return;
      }
      setSelectedIds([]);
      toast({
        title: "Bulk role updated",
        description: `Assigned ${targetRole.name} to ${res.data?.updatedCount ?? eligibleIds.length} member(s).`,
        tone: "success",
      });
      router.refresh();
    } finally {
      setMutating(false);
    }
  };

  const handleUpdateMember = async (
    id: string,
    patch: Partial<TeamMember>
  ) => {
    if (mutating) return;
    setMutating(true);
    try {
      const statusMap: Record<
        TeamMember["status"],
        "ACTIVE" | "INVITED" | "PENDING" | "SUSPENDED" | "INACTIVE"
      > = {
        Active: "ACTIVE",
        Invited: "INVITED",
        Pending: "PENDING",
        Suspended: "SUSPENDED",
        Inactive: "INACTIVE",
      };
      const res = await updateMemberAction({
        memberId: id,
        ...(patch.name ? { name: patch.name } : {}),
        ...(patch.department ? { department: patch.department } : {}),
        ...(patch.roleId ? { roleId: patch.roleId } : {}),
        ...(patch.status ? { status: statusMap[patch.status] } : {}),
      });
      if (!res.success) {
        toast({
          title: "Member update failed",
          description: res.error ?? "Could not update workspace member.",
          tone: "danger",
        });
        return;
      }
      toast({
        title: "Member updated",
        description: "Workspace member details saved.",
        tone: "success",
      });
      router.refresh();
    } finally {
      setMutating(false);
    }
  };

  const handleRemoveMember = async (id: string, displayName?: string) => {
    if (mutating) return;
    setMutating(true);
    try {
      const res = await removeMemberAction({ id });
      if (!res.success) {
        toast({
          title: "Remove failed",
          description: res.error ?? "Could not remove member.",
          tone: "danger",
        });
        return;
      }
      setSelectedIds((prev) => prev.filter((item) => item !== id));
      toast({
        title: id.startsWith("inv:") ? "Invitation cancelled" : "Member removed",
        description: displayName
          ? `${displayName} was removed from the organization.`
          : "Member removed from workspace directory.",
        tone: "success",
      });
      router.refresh();
    } finally {
      setMutating(false);
    }
  };

  const handleResendInvite = async (member: TeamMember) => {
    if (mutating) return;
    setMutating(true);
    try {
      const res = await resendInvitationAction({ id: member.id });
      if (!res.success) {
        toast({
          title: "Resend failed",
          description: res.error ?? "Could not resend invitation.",
          tone: "danger",
        });
        return;
      }
      toast({
        title: "Invitation resent",
        description: res.data?.inviteUrl
          ? `New invite link generated for ${member.email} (logged to server console).`
          : `New invitation email dispatched to ${member.email}.`,
        tone: "success",
      });
      router.refresh();
    } finally {
      setMutating(false);
    }
  };

  const columns: DataTableColumn<TeamMember>[] = [
    {
      id: "name",
      header: "Member",
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <ContactAvatar
            name={row.name}
            size="sm"
            online={row.status === "Active"}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-medium text-foreground">
                {row.name}
              </span>
              {row.isCurrentUser ? (
                <Badge variant="default" className="text-[10px]">
                  You
                </Badge>
              ) : null}
            </div>
            <p className="truncate text-[11px] text-muted-foreground sm:hidden">
              {row.email}
            </p>
          </div>
        </div>
      ),
    },
    {
      id: "email",
      header: "Email Address",
      headerClassName: "hidden md:table-cell",
      cellClassName: "hidden md:table-cell text-muted-foreground",
      render: (row) => <span className="text-xs">{row.email}</span>,
    },
    {
      id: "roleName",
      header: "Role",
      sortable: true,
      render: (row) => (
        <Badge variant="outline" className="font-medium">
          {row.roleName}
        </Badge>
      ),
    },
    {
      id: "department",
      header: "Department",
      headerClassName: "hidden lg:table-cell",
      cellClassName: "hidden lg:table-cell text-muted-foreground",
      render: (row) => <span className="text-xs">{row.department}</span>,
    },
    {
      id: "assignedConversations",
      header: "Assigned Conversations",
      sortable: true,
      align: "right",
      headerClassName: "hidden xl:table-cell",
      cellClassName: "hidden xl:table-cell",
      render: (row) => (
        <span className="font-medium tabular-nums text-foreground">
          {formatNumber(row.assignedConversations)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortable: true,
      render: (row) => (
        <StatusBadge
          label={row.status}
          tone={statusTone(row.status)}
          withDot
        />
      ),
    },
    {
      id: "lastActive",
      header: "Last Active",
      headerClassName: "hidden lg:table-cell",
      cellClassName: "hidden lg:table-cell text-muted-foreground",
      render: (row) => <span className="text-xs">{row.lastActive}</span>,
    },
    {
      id: "joinedDate",
      header: "Joined Date",
      sortable: true,
      headerClassName: "hidden xl:table-cell",
      cellClassName: "hidden xl:table-cell text-muted-foreground",
      render: (row) => <span className="text-xs">{row.joinedDate}</span>,
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <div
          className="flex justify-end"
          onClick={(e) => e.stopPropagation()}
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Actions for ${row.name}`}
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => setActiveMemberId(row.id)}>
                View Details
              </DropdownMenuItem>
              {row.status === "Invited" || row.status === "Pending" ? (
                <DropdownMenuItem onClick={() => void handleResendInvite(row)}>
                  Resend Invitation
                </DropdownMenuItem>
              ) : null}
              {row.status === "Active" && !row.isCurrentUser ? (
                <DropdownMenuItem
                  onClick={() =>
                    void handleUpdateMember(row.id, { status: "Suspended" })
                  }
                >
                  Suspend Member
                </DropdownMenuItem>
              ) : null}
              {(row.status === "Suspended" || row.status === "Inactive") && (
                <DropdownMenuItem
                  onClick={() =>
                    void handleUpdateMember(row.id, { status: "Active" })
                  }
                >
                  Reactivate Member
                </DropdownMenuItem>
              )}
              {!row.isCurrentUser ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-danger focus:text-danger"
                    onClick={() => void handleRemoveMember(row.id, row.name)}
                  >
                    Remove Member
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const allVisibleSelected =
    paginatedRows.length > 0 &&
    paginatedRows.every((r) => selectedIds.includes(r.id));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team Members"
        description="Manage your workspace members, invitations and access."
        actions={
          <>
            <ExportButton label="Export Members" onExport={handleExport} />
            <Button type="button" size="sm" onClick={() => setInviteOpen(true)}>
              <UserPlus className="mr-1.5 h-3.5 w-3.5" />
              Invite Member
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatsCard
          label="Total Members"
          value={kpis.total}
          helperText="Seats provisioned in workspace"
          icon={Users}
        />
        <StatsCard
          label="Active Members"
          value={kpis.active}
          helperText="Signed in and handling queues"
          icon={UserCheck}
          tone="success"
        />
        <StatsCard
          label="Pending Invitations"
          value={kpis.pending}
          helperText="Awaiting onboarding acceptance"
          icon={Clock}
          tone="warning"
        />
        <StatsCard
          label="Inactive Members"
          value={kpis.inactive}
          helperText="Suspended or inactive accounts"
          icon={UserMinus}
        />
      </div>

      <DataTableToolbar
        left={
          <>
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search name, email, role..."
              ariaLabel="Search team members"
              className="w-full sm:w-64"
            />
            <FilterDropdown
              label="Role"
              value={roleFilter}
              onChange={(val) => {
                setRoleFilter(val);
                setPage(1);
              }}
              options={roleOptions}
            />
            <FilterDropdown
              label="Status"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={statusOptions}
            />
            <FilterDropdown
              label="Department"
              value={departmentFilter}
              onChange={(val) => {
                setDepartmentFilter(val);
                setPage(1);
              }}
              options={departmentOptions}
            />
          </>
        }
        right={
          hasFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetFilters}
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset
            </Button>
          ) : null
        }
        bulkBar={
          selectedIds.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span>{selectedIds.length} member(s) selected</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={bulkRoleId}
                  onChange={(e) => setBulkRoleId(e.target.value)}
                  className="h-8 w-40 text-xs"
                  aria-label="Bulk assign role"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
                <Button
                  type="button"
                  size="sm"
                  disabled={mutating}
                  onClick={() => void handleBulkRoleUpdate()}
                >
                  {mutating ? "Updating..." : "Update Role"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedIds([])}
                >
                  Clear
                </Button>
              </div>
            </div>
          ) : null
        }
      />

      <DataTable
        rows={paginatedRows}
        columns={columns}
        getRowId={(row) => row.id}
        selectable
        selectedIds={selectedIds}
        onToggleRow={(id) =>
          setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
          )
        }
        onToggleAll={() => {
          if (allVisibleSelected) {
            setSelectedIds([]);
          } else {
            setSelectedIds(paginatedRows.map((r) => r.id));
          }
        }}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={handleSort}
        onRowClick={(row) => setActiveMemberId(row.id)}
        ariaLabel="Team members table"
        emptyState={
          <EmptyState
            icon={Users}
            title="No team members match your filters"
            description="Try clearing search keywords or adjusting role, status, and department filters."
            action={
              hasFilters ? (
                <Button type="button" variant="outline" onClick={resetFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        }
      />

      <Pagination
        page={safePage}
        pageSize={PAGE_SIZE}
        totalItems={filtered.length}
        onPageChange={setPage}
      />

      <InviteMemberModal
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        roles={roles}
        existingEmails={teamMembers.map((m) => m.email)}
        onInvite={async (values, roleName) => {
          const res = await inviteMemberAction({
            name: values.name,
            email: values.email,
            roleId: values.roleId,
            department: values.department,
            invitationMessage: values.invitationMessage,
          });
          if (res.success) {
            toast({
              title: "Invitation created",
              description: `${values.email} was invited as ${roleName}.`,
              tone: "success",
            });
            router.refresh();
          }
          return res;
        }}
      />

      <MemberDetailsDrawer
        member={activeMember}
        open={Boolean(activeMember)}
        onOpenChange={(open) => {
          if (!open) setActiveMemberId(null);
        }}
        roles={roles}
        onUpdateMember={handleUpdateMember}
        onRemoveMember={(id) => handleRemoveMember(id)}
        onResendInvite={handleResendInvite}
      />
    </div>
  );
}
