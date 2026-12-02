"use client";

import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, ShieldCheck, UserPlus } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";

import { FormModal } from "@/components/shared/form-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PERMISSION_CATEGORIES } from "@/config/permissions";
import type { ActionResult } from "@/types/api";
import { inviteMemberSchema, type InviteMemberValues } from "../schemas/team.schema";
import type { TeamMember, WorkspaceRole } from "@/types/admin";

interface InviteMemberModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roles: readonly WorkspaceRole[];
  existingEmails: readonly string[];
  onInvite: (
    values: InviteMemberValues,
    roleName: string
  ) => Promise<ActionResult<{ id: string; inviteUrl?: string }>>;
}

const DEPARTMENTS: readonly TeamMember["department"][] = [
  "Support",
  "Sales",
  "Marketing",
  "Operations",
  "Engineering",
];

function InviteMemberForm({
  roles,
  existingEmails,
  onClose,
  onInvite,
}: {
  roles: readonly WorkspaceRole[];
  existingEmails: readonly string[];
  onClose: () => void;
  onInvite: (
    values: InviteMemberValues,
    roleName: string
  ) => Promise<ActionResult<{ id: string; inviteUrl?: string }>>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const defaultRoleId =
    roles.find((r) => r.name.toUpperCase() === "AGENT")?.id ?? roles[0]?.id ?? "";

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<InviteMemberValues>({
    resolver: zodResolver(inviteMemberSchema),
    defaultValues: {
      name: "",
      email: "",
      roleId: defaultRoleId,
      department: "Support",
      invitationMessage: "",
    },
  });

  const selectedRoleId = useWatch({ control, name: "roleId" });

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0],
    [roles, selectedRoleId]
  );

  const grantedCategories = useMemo(() => {
    if (!selectedRole) return [];
    const set = new Set(selectedRole.permissions);
    return PERMISSION_CATEGORIES.map((cat) => ({
      id: cat.id,
      label: cat.label,
      count: cat.permissions.filter((p) => set.has(p.id)).length,
      total: cat.permissions.length,
    })).filter((c) => c.count > 0);
  }, [selectedRole]);

  const onSubmit = async (values: InviteMemberValues) => {
    setServerError(null);
    const normalizedEmail = values.email.trim().toLowerCase();
    if (existingEmails.some((e) => e.toLowerCase() === normalizedEmail)) {
      setError("email", {
        type: "manual",
        message: "A workspace member with this email already exists.",
      });
      return;
    }

    const roleName =
      roles.find((r) => r.id === values.roleId)?.name ?? "AGENT";
    const result = await onInvite(values, roleName);
    if (!result.success) {
      setServerError(result.error ?? "Failed to send invitation.");
      return;
    }
    onClose();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {serverError ? (
        <div className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {serverError}
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="invite-member-name"
            className="text-xs font-medium text-foreground"
          >
            Full Name
          </label>
          <Input
            id="invite-member-name"
            placeholder="e.g. Jordan Rivera"
            {...register("name")}
          />
          {errors.name ? (
            <p className="text-xs text-danger">{errors.name.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="invite-member-email"
            className="text-xs font-medium text-foreground"
          >
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="invite-member-email"
              type="email"
              placeholder="name@company.com"
              className="pl-8"
              {...register("email")}
            />
          </div>
          {errors.email ? (
            <p className="text-xs text-danger">{errors.email.message}</p>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="invite-member-role"
            className="text-xs font-medium text-foreground"
          >
            Role
          </label>
          <Select id="invite-member-role" {...register("roleId")}>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </Select>
          {errors.roleId ? (
            <p className="text-xs text-danger">{errors.roleId.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="invite-member-dept"
            className="text-xs font-medium text-foreground"
          >
            Department
          </label>
          <Select id="invite-member-dept" {...register("department")}>
            {DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </Select>
          {errors.department ? (
            <p className="text-xs text-danger">{errors.department.message}</p>
          ) : null}
        </div>
      </div>

      {selectedRole ? (
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              <span>Access Permissions ({selectedRole.permissions.length})</span>
            </div>
            <Badge variant="outline" className="text-[11px]">
              {selectedRole.name}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {selectedRole.description}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {grantedCategories.map((cat) => (
              <span
                key={cat.id}
                className="inline-flex items-center rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-foreground"
              >
                {cat.label} ({cat.count}/{cat.total})
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="invite-member-message"
          className="text-xs font-medium text-foreground"
        >
          Optional Invitation Message
        </label>
        <Textarea
          id="invite-member-message"
          rows={3}
          placeholder="Welcome to ConnectFlow! You will be handling VIP support queues..."
          {...register("invitationMessage")}
        />
        {errors.invitationMessage ? (
          <p className="text-xs text-danger">
            {errors.invitationMessage.message}
          </p>
        ) : null}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          <UserPlus className="mr-1.5 h-3.5 w-3.5" />
          {isSubmitting ? "Sending..." : "Send Invitation"}
        </Button>
      </div>
    </form>
  );
}

export function InviteMemberModal({
  open,
  onOpenChange,
  roles,
  existingEmails,
  onInvite,
}: InviteMemberModalProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title="Invite Team Member"
      description="Send a workspace invitation with role-based permissions. Invitees receive a secure expiring link to join this organization."
      maxWidthClass="max-w-xl"
    >
      {open ? (
        <InviteMemberForm
          roles={roles}
          existingEmails={existingEmails}
          onClose={() => onOpenChange(false)}
          onInvite={onInvite}
        />
      ) : null}
    </FormModal>
  );
}
