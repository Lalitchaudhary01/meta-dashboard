"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldPlus } from "lucide-react";
import { useForm } from "react-hook-form";

import { FormModal } from "@/components/shared/form-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createRoleSchema, type CreateRoleValues } from "../schemas/role.schema";
import type { WorkspaceRole } from "@/types/admin";

interface CreateRoleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roles: readonly WorkspaceRole[];
  onCreateRole: (input: {
    name: string;
    description: string;
    permissions: string[];
  }) => WorkspaceRole;
}

function CreateRoleForm({
  roles,
  onClose,
  onCreateRole,
}: {
  roles: readonly WorkspaceRole[];
  onClose: () => void;
  onCreateRole: (input: {
    name: string;
    description: string;
    permissions: string[];
  }) => WorkspaceRole;
}) {
  const [templateRoleId, setTemplateRoleId] = useState<string>(
    roles.find((r) => r.id === "role-agent")?.id ?? "none"
  );

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateRoleValues>({
    resolver: zodResolver(createRoleSchema),
    defaultValues: {
      name: "",
      description: "",
    },
  });

  const templatePermissions =
    templateRoleId === "none"
      ? ["dashboard.overview.view"]
      : (roles.find((r) => r.id === templateRoleId)?.permissions ?? [
          "dashboard.overview.view",
        ]);

  const onSubmit = (values: CreateRoleValues) => {
    const normalized = values.name.trim().toLowerCase();
    if (roles.some((r) => r.name.trim().toLowerCase() === normalized)) {
      setError("name", {
        type: "manual",
        message: "A role with this name already exists.",
      });
      return;
    }

    onCreateRole({
      name: values.name.trim(),
      description: values.description.trim(),
      permissions: [...templatePermissions],
    });
    onClose();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1.5">
        <label
          htmlFor="create-role-name"
          className="text-xs font-medium text-foreground"
        >
          Role Name
        </label>
        <Input
          id="create-role-name"
          placeholder="e.g. Support Supervisor"
          {...register("name")}
        />
        {errors.name ? (
          <p className="text-xs text-danger">{errors.name.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="create-role-description"
          className="text-xs font-medium text-foreground"
        >
          Description
        </label>
        <Textarea
          id="create-role-description"
          rows={3}
          placeholder="Describe what responsibilities and workspace modules this role owns..."
          {...register("description")}
        />
        {errors.description ? (
          <p className="text-xs text-danger">{errors.description.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="create-role-preset"
          className="text-xs font-medium text-foreground"
        >
          Starting Permission Preset
        </label>
        <Select
          id="create-role-preset"
          value={templateRoleId}
          onChange={(e) => setTemplateRoleId(e.target.value)}
        >
          <option value="none">Minimal (Overview read-only)</option>
          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              Clone from {role.name} ({role.permissions.length} permissions)
            </option>
          ))}
        </Select>
        <p className="text-[11px] text-muted-foreground">
          {templatePermissions.length} permission(s) will be pre-selected and
          can be refined immediately in the matrix.
        </p>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          <ShieldPlus className="mr-1.5 h-3.5 w-3.5" />
          Create Role
        </Button>
      </div>
    </form>
  );
}

export function CreateRoleModal({
  open,
  onOpenChange,
  roles,
  onCreateRole,
}: CreateRoleModalProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title="Create Custom Role"
      description="Create a new role for workspace members. Super Admin privileges cannot be created in workspace RBAC."
      maxWidthClass="max-w-lg"
    >
      {open ? (
        <CreateRoleForm
          roles={roles}
          onClose={() => onOpenChange(false)}
          onCreateRole={onCreateRole}
        />
      ) : null}
    </FormModal>
  );
}
