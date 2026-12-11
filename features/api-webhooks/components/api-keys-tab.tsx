"use client";

import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Activity,
  Ban,
  Check,
  Copy,
  KeyRound,
  MoreHorizontal,
  Plus,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Controller, useForm } from "react-hook-form";

import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { FormModal } from "@/components/shared/form-modal";
import { SearchInput } from "@/components/shared/search-input";
import { SideDrawer } from "@/components/shared/side-drawer";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/providers/toast-provider";
import { createApiKeyAction } from "../actions/create-api-key.action";
import { getApiKeyUsageAction } from "../actions/get-api-key-usage.action";
import { revokeApiKeyAction } from "../actions/revoke-api-key.action";
import { rotateApiKeyAction } from "../actions/rotate-api-key.action";
import { CONNECTFLOW_API_SCOPES } from "../constants/webhook-events";
import { createApiKeySchema, type CreateApiKeyValues } from "../schemas/developers.schema";
import type {
  ApiKeyHealthStatus,
  ApiKeySummaryDTO,
  ApiKeyUsageDTO,
} from "../types/developers.types";

interface ApiKeysTabProps {
  apiKeys: readonly ApiKeySummaryDTO[];
  onRefresh: () => void;
}

function keyStatusTone(
  status: ApiKeyHealthStatus
): "success" | "danger" | "warning" {
  switch (status) {
    case "ACTIVE":
      return "success";
    case "REVOKED":
      return "danger";
    case "EXPIRED":
      return "warning";
  }
}

function CreateApiKeyForm({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (token: string, name: string) => void;
}) {
  const { toast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CreateApiKeyValues>({
    resolver: zodResolver(createApiKeySchema),
    defaultValues: {
      name: "",
      expiration: "90_days",
      description: "",
      permissions: ["contacts.read", "messages.send"],
    },
  });

  const onSubmit = async (values: CreateApiKeyValues) => {
    setServerError(null);
    const res = await createApiKeyAction(values);
    if (!res.success || !res.data) {
      const msg = res.error ?? "Failed to create API key.";
      setServerError(msg);
      toast({ title: "API key creation failed", description: msg, tone: "danger" });
      return;
    }

    onClose();
    onCreated(res.data.oneTimeToken, res.data.key.name);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {serverError ? (
        <div className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-xs text-danger">
          {serverError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            API Key Name
          </label>
          <Input placeholder="e.g. Shopify Order Sync" {...register("name")} />
          {errors.name ? (
            <p className="text-xs text-danger">{errors.name.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="api-key-expiration"
            className="text-xs font-medium text-foreground"
          >
            Expiration
          </label>
          <Select id="api-key-expiration" {...register("expiration")}>
            <option value="30_days">30 Days</option>
            <option value="90_days">90 Days</option>
            <option value="1_year">1 Year</option>
            <option value="never">No Expiration</option>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-foreground">Description</label>
        <Textarea
          rows={2}
          placeholder="Used by billing service to dispatch transactional WhatsApp updates..."
          {...register("description")}
        />
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-foreground">
          Permission Scopes
        </label>
        <Controller
          control={control}
          name="permissions"
          render={({ field }) => (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {CONNECTFLOW_API_SCOPES.map((scope) => {
                const checked = field.value.includes(scope.id);
                return (
                  <label
                    key={scope.id}
                    className="flex cursor-pointer items-start gap-2 rounded-md border border-border px-2.5 py-2 text-xs hover:bg-muted/30"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(next) => {
                        if (next) {
                          field.onChange([...field.value, scope.id]);
                        } else {
                          field.onChange(
                            field.value.filter((item) => item !== scope.id)
                          );
                        }
                      }}
                      ariaLabel={`Grant ${scope.label}`}
                    />
                    <div>
                      <span className="font-mono text-[11px] font-medium">
                        {scope.label}
                      </span>
                      <p className="text-[10px] text-muted-foreground">
                        {scope.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        />
        {errors.permissions ? (
          <p className="text-xs text-danger">{errors.permissions.message}</p>
        ) : null}
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          <KeyRound className="mr-1.5 h-3.5 w-3.5" />
          {isSubmitting ? "Creating..." : "Create API Key"}
        </Button>
      </div>
    </form>
  );
}

export function ApiKeysTab({ apiKeys, onRefresh }: ApiKeysTabProps) {
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [oneTimeReveal, setOneTimeReveal] = useState<{
    name: string;
    token: string;
    actionLabel: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [activeKeyId, setActiveKeyId] = useState<string | null>(null);
  const [keyUsage, setKeyUsage] = useState<ApiKeyUsageDTO | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [rotateTarget, setRotateTarget] = useState<ApiKeySummaryDTO | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiKeySummaryDTO | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const activeKey = useMemo(
    () => apiKeys.find((k) => k.id === activeKeyId) ?? null,
    [apiKeys, activeKeyId]
  );

  const filteredKeys = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return apiKeys;
    return apiKeys.filter(
      (k) =>
        k.name.toLowerCase().includes(q) ||
        k.keyPrefix.toLowerCase().includes(q) ||
        k.description.toLowerCase().includes(q)
    );
  }, [apiKeys, search]);

  const openKeyDetails = (keyId: string) => {
    setActiveKeyId(keyId);
    setKeyUsage(null);
    setUsageLoading(true);
    void getApiKeyUsageAction({ id: keyId }).then((res) => {
      setUsageLoading(false);
      if (res.success && res.data) {
        setKeyUsage(res.data);
      }
    });
  };

  const handleCopyToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      toast({
        title: "API key copied",
        description: "Store it securely; it will never be displayed again.",
        tone: "success",
      });
    } catch {
      toast({
        title: "Copy manually",
        description: "Select and copy the full token shown above.",
        tone: "info",
      });
    }
  };

  const handleConfirmRotate = async () => {
    if (!rotateTarget) return;
    setBusyAction(true);
    const res = await rotateApiKeyAction({ id: rotateTarget.id });
    setBusyAction(false);
    if (!res.success || !res.data) {
      toast({
        title: "Key rotation failed",
        description: res.error ?? "Unable to rotate API key.",
        tone: "danger",
      });
      return;
    }
    setRotateTarget(null);
    setCopied(false);
    setOneTimeReveal({
      name: res.data.key.name,
      token: res.data.oneTimeToken,
      actionLabel: "Rotated",
    });
    onRefresh();
    toast({
      title: "API key rotated",
      description: "Previous token revoked immediately; copy the new token now.",
      tone: "success",
    });
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setBusyAction(true);
    const res = await revokeApiKeyAction({ id: revokeTarget.id });
    setBusyAction(false);
    if (!res.success) {
      toast({
        title: "Revocation failed",
        description: res.error ?? "Unable to revoke API key.",
        tone: "danger",
      });
      return;
    }
    toast({
      title: "API key revoked",
      description: `${revokeTarget.name} can no longer authenticate requests.`,
      tone: "info",
    });
    setRevokeTarget(null);
    onRefresh();
  };

  const columns: DataTableColumn<ApiKeySummaryDTO>[] = [
    {
      id: "name",
      header: "Key Name",
      render: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.name}</p>
          <p className="line-clamp-1 text-[11px] text-muted-foreground">
            {row.description || "No description"}
          </p>
        </div>
      ),
    },
    {
      id: "keyPrefix",
      header: "Masked Key",
      render: (row) => (
        <span className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-foreground">
          {row.keyPrefix}
        </span>
      ),
    },
    {
      id: "permissions",
      header: "Scopes",
      headerClassName: "hidden lg:table-cell",
      cellClassName: "hidden lg:table-cell",
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.permissions.slice(0, 2).map((p) => (
            <Badge key={p} variant="default" className="font-mono text-[10px]">
              {p}
            </Badge>
          ))}
          {row.permissions.length > 2 ? (
            <Badge variant="outline" className="text-[10px]">
              +{row.permissions.length - 2}
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: "usageCount",
      header: "Requests",
      align: "right",
      headerClassName: "hidden md:table-cell",
      cellClassName: "hidden md:table-cell",
      render: (row) => (
        <span className="tabular-nums text-xs font-medium text-foreground">
          {row.usageCount.toLocaleString()}
        </span>
      ),
    },
    {
      id: "lastUsedAt",
      header: "Last Used",
      headerClassName: "hidden xl:table-cell",
      cellClassName: "hidden xl:table-cell text-muted-foreground",
      render: (row) => (
        <span className="text-xs">
          {row.lastUsedAt
            ? row.lastUsedAt.replace("T", " ").slice(0, 19)
            : "Never"}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (row) => (
        <StatusBadge
          label={row.status}
          tone={keyStatusTone(row.status)}
          withDot
        />
      ),
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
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
              <DropdownMenuItem onClick={() => openKeyDetails(row.id)}>
                View Usage &amp; Details
              </DropdownMenuItem>
              {row.status !== "REVOKED" ? (
                <>
                  <DropdownMenuItem onClick={() => setRotateTarget(row)}>
                    <RefreshCw className="mr-2 h-3.5 w-3.5" />
                    Rotate Key
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-danger focus:text-danger"
                    onClick={() => setRevokeTarget(row)}
                  >
                    <Ban className="mr-2 h-3.5 w-3.5" />
                    Revoke Key
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Filter API keys by name or prefix..."
            className="w-full sm:w-64"
          />
          <p className="text-xs text-muted-foreground">
            Keys are hashed with SHA-256 at rest and shown only once when issued.
          </p>
        </div>
        <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Create API Key
        </Button>
      </div>

      {oneTimeReveal ? (
        <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-primary" />
              <p className="text-xs font-semibold text-foreground">
                {oneTimeReveal.actionLabel} API Key for &ldquo;{oneTimeReveal.name}&rdquo; — Copy Now (Shown Once)
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOneTimeReveal(null)}
            >
              Dismiss
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <code className="flex-1 break-all font-mono text-xs text-foreground">
              {oneTimeReveal.token}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleCopyToken(oneTimeReveal.token)}
            >
              {copied ? (
                <Check className="mr-1.5 h-3.5 w-3.5 text-primary" />
              ) : (
                <Copy className="mr-1.5 h-3.5 w-3.5" />
              )}
              {copied ? "Copied" : "Copy Key"}
            </Button>
          </div>
        </div>
      ) : null}

      {filteredKeys.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title={apiKeys.length === 0 ? "No API keys provisioned" : "No matching API keys"}
          description="Create a scoped Bearer API key to integrate external applications with /api/v1/."
        />
      ) : (
        <DataTable<ApiKeySummaryDTO>
          rows={filteredKeys}
          columns={columns}
          getRowId={(r) => r.id}
          onRowClick={(r) => openKeyDetails(r.id)}
          ariaLabel="API keys table"
        />
      )}

      <FormModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create Scoped API Key"
        description="Issue a SHA-256 hashed Bearer key scoped strictly to your active workspace."
      >
        <CreateApiKeyForm
          onClose={() => setCreateOpen(false)}
          onCreated={(token, name) => {
            setCopied(false);
            setOneTimeReveal({ name, token, actionLabel: "Issued" });
            onRefresh();
            toast({
              title: "API key created",
              description: "Copy your one-time key from the banner above.",
              tone: "success",
            });
          }}
        />
      </FormModal>

      <SideDrawer
        open={Boolean(activeKey)}
        onOpenChange={(open) => {
          if (!open) setActiveKeyId(null);
        }}
        title={activeKey?.name ?? "API Key Details"}
        subtitle={
          activeKey
            ? `${activeKey.keyPrefix} · Created by ${activeKey.createdBy}`
            : undefined
        }
        footer={
          activeKey && activeKey.status !== "REVOKED" ? (
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const target = activeKey;
                  setActiveKeyId(null);
                  setRotateTarget(target);
                }}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Rotate Key
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-danger hover:text-danger"
                onClick={() => {
                  const target = activeKey;
                  setActiveKeyId(null);
                  setRevokeTarget(target);
                }}
              >
                <Ban className="mr-1.5 h-3.5 w-3.5" />
                Revoke Key
              </Button>
            </div>
          ) : undefined
        }
      >
        {activeKey ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3">
              <div>
                <p className="text-[11px] text-muted-foreground">Status</p>
                <div className="mt-1">
                  <StatusBadge
                    label={activeKey.status}
                    tone={keyStatusTone(activeKey.status)}
                    withDot
                  />
                </div>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Expiration</p>
                <p className="mt-1 font-medium text-foreground">
                  {activeKey.expiresAt
                    ? activeKey.expiresAt.slice(0, 10)
                    : "No expiration"}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Total Requests</p>
                <p className="mt-1 font-semibold tabular-nums text-foreground">
                  {activeKey.usageCount.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Last Used</p>
                <p className="mt-1 font-medium text-foreground">
                  {activeKey.lastUsedAt
                    ? activeKey.lastUsedAt.replace("T", " ").slice(0, 19)
                    : "Never"}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="font-semibold text-foreground">Granted Scopes</p>
              <div className="flex flex-wrap gap-1.5">
                {activeKey.permissions.map((perm) => (
                  <Badge key={perm} variant="default" className="font-mono text-[11px]">
                    {perm}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Activity className="h-3.5 w-3.5 text-primary" />
                  Key Telemetry (30 Days)
                </p>
              </div>
              {usageLoading ? (
                <p className="text-muted-foreground">Loading key usage...</p>
              ) : keyUsage ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-card p-2.5 text-center">
                    <div>
                      <p className="text-[10px] text-muted-foreground">24h</p>
                      <p className="font-semibold tabular-nums">
                        {keyUsage.last24hRequests}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">30d</p>
                      <p className="font-semibold tabular-nums">
                        {keyUsage.last30dRequests}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">Errors</p>
                      <p className="font-semibold tabular-nums text-danger">
                        {keyUsage.errorCount30d}
                      </p>
                    </div>
                  </div>
                  {keyUsage.recentLogs.length > 0 ? (
                    <div className="space-y-1">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        Recent Requests
                      </p>
                      {keyUsage.recentLogs.slice(0, 6).map((log) => (
                        <div
                          key={log.id}
                          className="flex items-center justify-between rounded border border-border px-2.5 py-1.5"
                        >
                          <span className="font-mono text-[11px]">
                            {log.method} {log.endpoint}
                          </span>
                          <Badge
                            variant={log.statusCode >= 400 ? "danger" : "outline"}
                            className="font-mono text-[10px]"
                          >
                            {log.statusCode}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-muted-foreground">No requests recorded for this key yet.</p>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </SideDrawer>

      <ConfirmationDialog
        open={Boolean(rotateTarget)}
        onOpenChange={(open) => {
          if (!open) setRotateTarget(null);
        }}
        title="Rotate API Key?"
        description={`Rotating "${rotateTarget?.name}" will immediately revoke the old key and issue a brand-new token with identical scopes.`}
        confirmLabel={busyAction ? "Rotating..." : "Rotate Key"}
        onConfirm={handleConfirmRotate}
      />

      <ConfirmationDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title="Revoke API Key?"
        description={`Any clients using "${revokeTarget?.name}" (${revokeTarget?.keyPrefix}) will immediately receive HTTP 401 Unauthorized.`}
        confirmLabel={busyAction ? "Revoking..." : "Revoke Key"}
        destructive
        onConfirm={handleConfirmRevoke}
      />
    </div>
  );
}
