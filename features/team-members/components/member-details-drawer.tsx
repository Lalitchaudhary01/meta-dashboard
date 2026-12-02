"use client";

import { useMemo, useState } from "react";
import {
  Ban,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Mail,
  MessageSquare,
  RefreshCw,
  Shield,
  Trash2,
  X,
} from "lucide-react";

import { ActivityTimeline } from "@/components/shared/activity-timeline";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { ContactAvatar } from "@/components/shared/contact-avatar";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PERMISSION_CATEGORIES } from "@/config/permissions";
import type {
  DepartmentName,
  MemberStatus,
  TeamMember,
  WorkspaceRole,
} from "@/types/admin";

interface MemberDetailsDrawerProps {
  member: TeamMember | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roles: readonly WorkspaceRole[];
  onUpdateMember: (id: string, patch: Partial<TeamMember>) => Promise<void> | void;
  onRemoveMember: (id: string) => Promise<void> | void;
  onResendInvite: (member: TeamMember) => Promise<void> | void;
}

const DEPARTMENTS: readonly DepartmentName[] = [
  "Support",
  "Sales",
  "Marketing",
  "Operations",
  "Engineering",
];

function getMemberStatusTone(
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

function EditMemberInlineForm({
  member,
  roles,
  onSave,
  onCancel,
}: {
  member: TeamMember;
  roles: readonly WorkspaceRole[];
  onSave: (patch: Partial<TeamMember>) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(member.name);
  const [department, setDepartment] = useState<DepartmentName>(
    member.department
  );
  const [roleId, setRoleId] = useState(member.roleId);
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("Name must be at least 2 characters.");
      return;
    }
    const roleName =
      roles.find((r) => r.id === roleId)?.name ?? member.roleName;
    onSave({
      name: trimmed,
      department,
      roleId: member.isCurrentUser ? member.roleId : roleId,
      roleName: member.isCurrentUser ? member.roleName : roleName,
    });
  };

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-foreground">
          Edit Member Profile
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={onCancel}
        >
          <X className="mr-1 h-3 w-3" />
          Cancel
        </Button>
      </div>
      <div className="space-y-1">
        <label className="text-[11px] font-medium text-muted-foreground">
          Full Name
        </label>
        <Input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
        />
        {error ? <p className="text-xs text-danger">{error}</p> : null}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            Department
          </label>
          <Select
            value={department}
            onChange={(e) => setDepartment(e.target.value as DepartmentName)}
            aria-label="Member department"
          >
            {DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">
            Role
          </label>
          <Select
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
            disabled={Boolean(member.isCurrentUser)}
            aria-label="Member role"
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {member.isCurrentUser ? (
        <p className="text-[11px] text-muted-foreground">
          Your own Admin role cannot be downgraded here to prevent lockout.
        </p>
      ) : null}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" size="sm" onClick={handleSave}>
          Save Changes
        </Button>
      </div>
    </div>
  );
}

export function MemberDetailsDrawer({
  member,
  open,
  onOpenChange,
  roles,
  onUpdateMember,
  onRemoveMember,
  onResendInvite,
}: MemberDetailsDrawerProps) {
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    "suspend" | "remove" | "cancel_invite" | null
  >(null);

  const memberRole = useMemo(() => {
    if (!member) return undefined;
    return roles.find((r) => r.id === member.roleId);
  }, [member, roles]);

  const permissionSummary = useMemo(() => {
    if (!memberRole) return [];
    const granted = new Set(memberRole.permissions);
    return PERMISSION_CATEGORIES.map((cat) => ({
      id: cat.id,
      label: cat.label,
      grantedCount: cat.permissions.filter((p) => granted.has(p.id)).length,
      totalCount: cat.permissions.length,
    })).filter((c) => c.grantedCount > 0);
  }, [memberRole]);

  if (!member) {
    return (
      <SideDrawer
        open={open}
        onOpenChange={onOpenChange}
        title="Member Details"
      >
        <div />
      </SideDrawer>
    );
  }

  const isEditing = editingMemberId === member.id;
  const isInvitedOrPending =
    member.status === "Invited" || member.status === "Pending";

  const handleRoleQuickChange = (newRoleId: string) => {
    if (member.isCurrentUser || newRoleId === member.roleId) return;
    const roleName =
      roles.find((r) => r.id === newRoleId)?.name ?? member.roleName;
    onUpdateMember(member.id, { roleId: newRoleId, roleName });
  };

  return (
    <>
      <SideDrawer
        open={open}
        onOpenChange={(next) => {
          if (!next) setEditingMemberId(null);
          onOpenChange(next);
        }}
        title="Member Details"
        subtitle={member.email}
        widthClass="w-full max-w-lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-danger hover:text-danger"
              disabled={Boolean(member.isCurrentUser)}
              onClick={() =>
                setConfirmAction(
                  isInvitedOrPending ? "cancel_invite" : "remove"
                )
              }
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              {isInvitedOrPending ? "Cancel Invitation" : "Remove Member"}
            </Button>

            <div className="flex items-center gap-2">
              {isInvitedOrPending ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onResendInvite(member)}
                >
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  Resend Invite
                </Button>
              ) : null}

              {member.status === "Active" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={Boolean(member.isCurrentUser)}
                  onClick={() => setConfirmAction("suspend")}
                >
                  <Ban className="mr-1.5 h-3.5 w-3.5" />
                  Suspend Member
                </Button>
              ) : null}

              {member.status === "Suspended" || member.status === "Inactive" ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    onUpdateMember(member.id, { status: "Active" })
                  }
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                  Reactivate Member
                </Button>
              ) : null}
            </div>
          </div>
        }
      >
        <div className="space-y-6">
          {/* Profile Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <ContactAvatar
                name={member.name}
                size="lg"
                online={member.status === "Active"}
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    {member.name}
                  </h3>
                  {member.isCurrentUser ? (
                    <Badge variant="default" className="text-[10px]">
                      You
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <Mail className="h-3 w-3" />
                  {member.email}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <StatusBadge
                    label={member.status}
                    tone={getMemberStatusTone(member.status)}
                    withDot
                  />
                  <Badge variant="outline" className="text-[11px]">
                    {member.roleName}
                  </Badge>
                </div>
              </div>
            </div>

            {!isEditing ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingMemberId(member.id)}
              >
                <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                Edit Member
              </Button>
            ) : null}
          </div>

          {isEditing ? (
            <EditMemberInlineForm
              key={member.id}
              member={member}
              roles={roles}
              onCancel={() => setEditingMemberId(null)}
              onSave={(patch) => {
                onUpdateMember(member.id, patch);
                setEditingMemberId(null);
              }}
            />
          ) : null}

          {/* Metadata Grid */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-3.5 text-xs">
            <div className="space-y-0.5">
              <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Building2 className="h-3 w-3" />
                Department
              </span>
              <p className="font-medium text-foreground">{member.department}</p>
            </div>
            <div className="space-y-0.5">
              <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <MessageSquare className="h-3 w-3" />
                Assigned Conversations
              </span>
              <p className="font-medium tabular-nums text-foreground">
                {member.assignedConversations}
              </p>
            </div>
            <div className="space-y-0.5">
              <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Clock className="h-3 w-3" />
                Last Login / Active
              </span>
              <p className="font-medium text-foreground">{member.lastActive}</p>
            </div>
            <div className="space-y-0.5">
              <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Calendar className="h-3 w-3" />
                Joined Date
              </span>
              <p className="font-medium text-foreground">{member.joinedDate}</p>
            </div>
          </div>

          {/* Quick Role Change */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                Change Role
              </span>
              {member.isCurrentUser ? (
                <span className="text-[11px] text-muted-foreground">
                  Locked for active Admin session
                </span>
              ) : null}
            </div>
            <Select
              value={member.roleId}
              onChange={(e) => handleRoleQuickChange(e.target.value)}
              disabled={Boolean(member.isCurrentUser)}
              aria-label="Change member role"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </div>

          {/* Permissions Summary */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Shield className="h-3.5 w-3.5 text-primary" />
                Permissions Summary
              </span>
              <span className="text-[11px] text-muted-foreground">
                {memberRole?.permissions.length ?? 0} granted
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {permissionSummary.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-md border border-border bg-card px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-medium text-foreground">
                    {cat.label}
                  </span>
                  <span className="tabular-nums text-[11px] text-muted-foreground">
                    {cat.grantedCount}/{cat.totalCount}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Activity History */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-foreground">
              Activity History
            </h4>
            <ActivityTimeline
              items={member.activities}
              emptyMessage="No recent workspace actions recorded for this member."
            />
          </div>
        </div>
      </SideDrawer>

      <ConfirmationDialog
        open={confirmAction === "suspend"}
        onOpenChange={(v) => {
          if (!v) setConfirmAction(null);
        }}
        title="Suspend Workspace Member"
        description={`Are you sure you want to suspend ${member.name}? They will immediately lose access to the inbox and workspace until reactivated.`}
        confirmLabel="Suspend Member"
        destructive
        onConfirm={async () => {
          await onUpdateMember(member.id, { status: "Suspended" });
          setConfirmAction(null);
        }}
      />

      <ConfirmationDialog
        open={confirmAction === "remove" || confirmAction === "cancel_invite"}
        onOpenChange={(v) => {
          if (!v) setConfirmAction(null);
        }}
        title={
          confirmAction === "cancel_invite"
            ? "Cancel Member Invitation"
            : "Remove Workspace Member"
        }
        description={
          confirmAction === "cancel_invite"
            ? `Withdraw the pending workspace invitation for ${member.email}?`
            : `Remove ${member.name} from the ConnectFlow workspace? Their historical audit logs will be retained.`
        }
        confirmLabel={
          confirmAction === "cancel_invite"
            ? "Cancel Invitation"
            : "Remove Member"
        }
        destructive
        onConfirm={async () => {
          await onRemoveMember(member.id);
          setConfirmAction(null);
          onOpenChange(false);
        }}
      />
    </>
  );
}
