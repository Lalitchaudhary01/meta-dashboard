"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldPlus,
  Users,
} from "lucide-react";

import { CreateRoleModal } from "./create-role-modal";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { SearchInput } from "@/components/shared/search-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ALL_PERMISSION_IDS,
  PERMISSION_CATEGORIES,
} from "@/config/permissions";
import { useCrmState } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import {
  createRoleAction,
  updateRolePermissionsAction,
} from "../actions/role.action";
import { isCriticalSelfPermissionLocked } from "../services/role.service";

const SENSITIVE_PERMISSION_SET = new Set(
  PERMISSION_CATEGORIES.flatMap((cat) =>
    cat.permissions.filter((p) => p.sensitive).map((p) => p.id)
  )
);

export function RolesWorkspace() {
  const router = useRouter();
  const { roles, teamMembers } = useCrmState();
  const { toast } = useToast();

  const currentUserRoleId = useMemo(
    () => teamMembers.find((m) => m.isCurrentUser)?.roleId ?? "",
    [teamMembers]
  );

  const [selectedRoleId, setSelectedRoleId] = useState<string>(
    roles[0]?.id ?? ""
  );
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [savingPermissions, setSavingPermissions] = useState(false);

  const [draft, setDraft] = useState<{
    roleId: string;
    permissions: string[];
  } | null>(null);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0],
    [roles, selectedRoleId]
  );

  const memberCountByRole = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const member of teamMembers) {
      counts[member.roleId] = (counts[member.roleId] ?? 0) + 1;
    }
    return counts;
  }, [teamMembers]);

  const activePermissions = useMemo(() => {
    if (!selectedRole) return [];
    if (draft && draft.roleId === selectedRole.id) {
      return draft.permissions;
    }
    return selectedRole.permissions;
  }, [selectedRole, draft]);

  const activePermissionSet = useMemo(
    () => new Set(activePermissions),
    [activePermissions]
  );

  const diffSummary = useMemo(() => {
    if (!selectedRole) return { added: [] as string[], removed: [] as string[] };
    const savedSet = new Set(selectedRole.permissions);
    const added = activePermissions.filter((id) => !savedSet.has(id));
    const removed = selectedRole.permissions.filter(
      (id) => !activePermissionSet.has(id)
    );
    return { added, removed };
  }, [selectedRole, activePermissions, activePermissionSet]);

  const isDirty =
    diffSummary.added.length > 0 || diffSummary.removed.length > 0;

  const touchesSensitivePermission = useMemo(
    () =>
      diffSummary.added.some((id) => SENSITIVE_PERMISSION_SET.has(id)) ||
      diffSummary.removed.some((id) => SENSITIVE_PERMISSION_SET.has(id)),
    [diffSummary]
  );

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return PERMISSION_CATEGORIES;
    return PERMISSION_CATEGORIES.map((cat) => ({
      ...cat,
      permissions: cat.permissions.filter(
        (p) =>
          p.label.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          cat.label.toLowerCase().includes(q)
      ),
    })).filter((cat) => cat.permissions.length > 0);
  }, [search]);

  const updateActivePermissions = (nextList: string[]) => {
    if (!selectedRole) return;
    setDraft({
      roleId: selectedRole.id,
      permissions: Array.from(new Set(nextList)),
    });
  };

  const handleTogglePermission = (permissionId: string, next: boolean) => {
    if (!selectedRole) return;
    if (
      !next &&
      isCriticalSelfPermissionLocked(
        selectedRole.id,
        permissionId,
        currentUserRoleId
      )
    ) {
      toast({
        title: "Self-lockout protection",
        description:
          "Critical Admin permissions cannot be revoked from your active role.",
        tone: "danger",
      });
      return;
    }

    if (next) {
      updateActivePermissions([...activePermissions, permissionId]);
    } else {
      updateActivePermissions(
        activePermissions.filter((id) => id !== permissionId)
      );
    }
  };

  const handleSelectCategory = (categoryId: string) => {
    const cat = PERMISSION_CATEGORIES.find((c) => c.id === categoryId);
    if (!cat) return;
    const ids = cat.permissions.map((p) => p.id);
    updateActivePermissions([...activePermissions, ...ids]);
  };

  const handleClearCategory = (categoryId: string) => {
    if (!selectedRole) return;
    const cat = PERMISSION_CATEGORIES.find((c) => c.id === categoryId);
    if (!cat) return;
    const idsToRemove = new Set(
      cat.permissions
        .map((p) => p.id)
        .filter(
          (id) =>
            !isCriticalSelfPermissionLocked(
              selectedRole.id,
              id,
              currentUserRoleId
            )
        )
    );
    updateActivePermissions(
      activePermissions.filter((id) => !idsToRemove.has(id))
    );
  };

  const commitSave = async () => {
    if (!selectedRole || savingPermissions) return;
    setSavingPermissions(true);
    try {
      const res = await updateRolePermissionsAction({
        roleId: selectedRole.id,
        permissions: activePermissions,
      });
      if (!res.success) {
        toast({
          title: "Could not update permissions",
          description: res.error ?? "Permission change was rejected.",
          tone: "danger",
        });
        return;
      }
      setDraft(null);
      setConfirmSaveOpen(false);
      toast({
        title: "Permissions updated",
        description: `Saved ${activePermissions.length} permission(s) for ${selectedRole.name}.`,
        tone: "success",
      });
      router.refresh();
    } finally {
      setSavingPermissions(false);
    }
  };

  const handleSaveClick = () => {
    if (!selectedRole || !isDirty || savingPermissions) return;
    if (touchesSensitivePermission || selectedRole.isSystem) {
      setConfirmSaveOpen(true);
      return;
    }
    void commitSave();
  };

  if (!selectedRole) {
    return null;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles & Permissions"
        description="Define workspace roles and configure granular access controls across modules."
        actions={
          <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
            <ShieldPlus className="mr-1.5 h-3.5 w-3.5" />
            Create Role
          </Button>
        }
      />

      {/* Roles Overview Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {roles.map((role) => {
          const isSelected = role.id === selectedRole.id;
          const memberCount = memberCountByRole[role.id] ?? 0;
          return (
            <button
              key={role.id}
              type="button"
              onClick={() => setSelectedRoleId(role.id)}
              className={cn(
                "group rounded-xl border bg-card p-4 text-left transition-all",
                isSelected
                  ? "border-primary ring-1 ring-primary/30"
                  : "border-border hover:border-border/80 hover:bg-muted/30"
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-md border",
                      isSelected
                        ? "border-primary/30 bg-primary/10 text-primary"
                        : "border-border bg-muted/40 text-muted-foreground"
                    )}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-sm font-semibold text-foreground">
                    {role.name}
                  </span>
                </div>
                <Badge
                  variant={role.isSystem ? "default" : "outline"}
                  className="text-[10px]"
                >
                  {role.isSystem ? "System" : "Custom"}
                </Badge>
              </div>

              <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                {role.description}
              </p>

              <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-2.5 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Users className="h-3 w-3" />
                  {memberCount} member{memberCount === 1 ? "" : "s"}
                </span>
                <span className="tabular-nums font-medium text-foreground">
                  {role.permissions.length}/{ALL_PERMISSION_IDS.length} perms
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Permission Matrix Card */}
      <Card className="overflow-hidden border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">
                {selectedRole.name} Permission Matrix
              </h2>
              <Badge variant="outline" className="text-[11px] tabular-nums">
                {activePermissions.length} of {ALL_PERMISSION_IDS.length} enabled
              </Badge>
              {isDirty ? (
                <Badge
                  variant="warning"
                  className="text-[11px]"
                >
                  Unsaved changes
                </Badge>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {selectedRole.description} • Updated {selectedRole.updatedAt}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search permissions..."
              ariaLabel="Search permissions"
              className="w-full sm:w-56"
            />
            {isDirty ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDraft(null)}
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Discard
                </Button>
                <Button type="button" size="sm" onClick={handleSaveClick}>
                  <Check className="mr-1.5 h-3.5 w-3.5" />
                  Save Permissions
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {selectedRole.id === currentUserRoleId ? (
          <div className="flex items-start gap-2.5 border-b border-border bg-amber-500/5 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              You are viewing your active session&apos;s Admin role. Core
              workspace access permissions are locked to prevent accidental
              self-lockout.
            </span>
          </div>
        ) : null}

        <div className="divide-y divide-border">
          {filteredCategories.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No permissions match &ldquo;{search}&rdquo;.
            </div>
          ) : (
            filteredCategories.map((category) => {
              const grantedCount = category.permissions.filter((p) =>
                activePermissionSet.has(p.id)
              ).length;

              return (
                <div key={category.id} className="p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
                        {category.label}
                      </h3>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                        {grantedCount}/{category.permissions.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => handleSelectCategory(category.id)}
                      >
                        Select all
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[11px] text-muted-foreground"
                        onClick={() => handleClearCategory(category.id)}
                      >
                        Clear all
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {category.permissions.map((perm) => {
                      const checked = activePermissionSet.has(perm.id);
                      const locked = isCriticalSelfPermissionLocked(
                        selectedRole.id,
                        perm.id,
                        currentUserRoleId
                      );

                      return (
                        <div
                          key={perm.id}
                          onClick={() => {
                            if (!locked) {
                              handleTogglePermission(perm.id, !checked);
                            }
                          }}
                          className={cn(
                            "flex items-start gap-3 rounded-lg border p-3 transition-colors",
                            locked
                              ? "cursor-not-allowed border-border/70 bg-muted/30 opacity-85"
                              : "cursor-pointer",
                            !locked && checked
                              ? "border-primary/40 bg-primary/[0.04]"
                              : !locked &&
                                  "border-border bg-background hover:bg-muted/30"
                          )}
                        >
                          <div
                            className="pt-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Checkbox
                              checked={checked}
                              disabled={locked}
                              onCheckedChange={(next) =>
                                handleTogglePermission(perm.id, next)
                              }
                              ariaLabel={`Toggle ${perm.label}`}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-medium text-foreground">
                                {perm.label}
                              </span>
                              {perm.sensitive ? (
                                <Badge
                                  variant="outline"
                                  className="border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[10px] text-amber-700 dark:text-amber-300"
                                >
                                  Sensitive
                                </Badge>
                              ) : null}
                              {locked ? (
                                <span
                                  title="Locked for your active Admin role"
                                  className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground"
                                >
                                  <Lock className="h-2.5 w-2.5" />
                                  Locked
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                              {perm.description}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {isDirty ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <span>
                Pending changes: +{diffSummary.added.length} added, -
                {diffSummary.removed.length} removed
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDraft(null)}
              >
                Reset
              </Button>
              <Button type="button" size="sm" onClick={handleSaveClick}>
                Save Permissions
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <CreateRoleModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        roles={roles}
        onCreateRole={async (input) => {
          const res = await createRoleAction(input);
          if (res.success && res.data?.id) {
            setSelectedRoleId(res.data.id);
            setDraft(null);
            toast({
              title: "Role created",
              description: `Created "${input.name}" with ${input.permissions.length} permission(s).`,
              tone: "success",
            });
            router.refresh();
          }
          return res;
        }}
      />

      <ConfirmationDialog
        open={confirmSaveOpen}
        onOpenChange={setConfirmSaveOpen}
        title="Confirm Permission Changes"
        description={`You are modifying ${selectedRole.isSystem ? "a system role" : "permissions"} for "${selectedRole.name}" (+${diffSummary.added.length} added, -${diffSummary.removed.length} removed)${touchesSensitivePermission ? ", including sensitive permissions" : ""}. Apply these access changes immediately?`}
        confirmLabel={savingPermissions ? "Applying..." : "Apply Changes"}
        onConfirm={() => void commitSave()}
      />

      <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
        <ShieldAlert className="h-4 w-4 shrink-0 text-primary" />
        <span>
          Workspace RBAC enforces least-privilege defaults. Super Admin role
          creation is intentionally disabled and RBAC changes are logged in
          Activity Logs.
        </span>
      </div>
    </div>
  );
}
