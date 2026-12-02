"use client";

import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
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
import { FormModal } from "@/components/shared/form-modal";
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
import { crmActions } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import { createApiKeySchema, type CreateApiKeyValues } from "../schemas/developers.schema";
import type { ApiKeyStatus, DeveloperApiKey } from "@/types/admin";

interface ApiKeysTabProps {
  apiKeys: readonly DeveloperApiKey[];
}

const API_SCOPES: readonly { id: string; label: string }[] = [
  { id: "messages.send", label: "messages.send" },
  { id: "contacts.read", label: "contacts.read" },
  { id: "contacts.write", label: "contacts.write" },
  { id: "templates.read", label: "templates.read" },
  { id: "campaigns.read", label: "campaigns.read" },
  { id: "reports.read", label: "reports.read" },
  { id: "webhooks.manage", label: "webhooks.manage" },
];

function computeExpiryIso(
  expiration: CreateApiKeyValues["expiration"]
): string {
  switch (expiration) {
    case "30_days":
      return "2027-01-01";
    case "90_days":
      return "2027-03-02";
    case "1_year":
      return "2027-12-02";
    case "never":
      return "No expiry";
  }
}

function keyStatusTone(
  status: ApiKeyStatus
): "success" | "danger" | "warning" {
  switch (status) {
    case "Active":
      return "success";
    case "Revoked":
      return "danger";
    case "Expired":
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
      permissions: ["messages.send", "contacts.read"],
    },
  });

  const onSubmit = (values: CreateApiKeyValues) => {
    const { record, oneTimeDemoToken } = crmActions.createApiKey({
      name: values.name.trim(),
      description: values.description.trim() || "Demo API integration key",
      permissions: values.permissions,
      expiresAt: computeExpiryIso(values.expiration),
    });
    onClose();
    onCreated(oneTimeDemoToken, record.name);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">
            API Key Name
          </label>
          <Input
            placeholder="e.g. Shopify Order Sync"
            {...register("name")}
          />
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
        <label className="text-xs font-medium text-foreground">
          Description
        </label>
        <Textarea
          rows={2}
          placeholder="Used by billing service to dispatch transactional WhatsApp receipts..."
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
              {API_SCOPES.map((scope) => {
                const checked = field.value.includes(scope.id);
                return (
                  <label
                    key={scope.id}
                    className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 py-2 text-xs hover:bg-muted/30"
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
                    <span className="font-mono text-[11px]">{scope.label}</span>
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
          Generate Demo Key
        </Button>
      </div>
    </form>
  );
}

export function ApiKeysTab({ apiKeys }: ApiKeysTabProps) {
  const { toast } = useToast();

  const [createOpen, setCreateOpen] = useState(false);
  const [oneTimeReveal, setOneTimeReveal] = useState<{
    name: string;
    token: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [activeKeyId, setActiveKeyId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<DeveloperApiKey | null>(
    null
  );

  const activeKey = useMemo(
    () => apiKeys.find((k) => k.id === activeKeyId) ?? null,
    [apiKeys, activeKeyId]
  );

  const handleCopyToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      toast({
        title: "Copied demo token",
        description: "Demo token copied to clipboard.",
        tone: "success",
      });
    } catch {
      toast({
        title: "Copy manually",
        description: "Select and copy the one-time demo token shown above.",
        tone: "info",
      });
    }
  };

  const columns: DataTableColumn<DeveloperApiKey>[] = [
    {
      id: "name",
      header: "Key Name",
      render: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.name}</p>
          <p className="line-clamp-1 text-[11px] text-muted-foreground">
            {row.description}
          </p>
        </div>
      ),
    },
    {
      id: "prefix",
      header: "Key Prefix",
      render: (row) => (
        <span className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-foreground">
          {row.prefix}
        </span>
      ),
    },
    {
      id: "permissions",
      header: "Permissions",
      headerClassName: "hidden lg:table-cell",
      cellClassName: "hidden lg:table-cell",
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.permissions.slice(0, 2).map((p) => (
            <Badge
              key={p}
              variant="default"
              className="font-mono text-[10px]"
            >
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
      id: "createdAt",
      header: "Created / Expires",
      headerClassName: "hidden md:table-cell",
      cellClassName: "hidden md:table-cell text-muted-foreground",
      render: (row) => (
        <div className="text-xs">
          <p className="text-foreground">{row.createdAt}</p>
          <p className="text-[11px] text-muted-foreground">
            Exp: {row.expiresAt}
          </p>
        </div>
      ),
    },
    {
      id: "lastUsed",
      header: "Last Used",
      headerClassName: "hidden xl:table-cell",
      cellClassName: "hidden xl:table-cell text-muted-foreground",
      render: (row) => <span className="text-xs">{row.lastUsed}</span>,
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
              <DropdownMenuItem onClick={() => setActiveKeyId(row.id)}>
                View Details
              </DropdownMenuItem>
              {row.status === "Active" ? (
                <>
                  <DropdownMenuItem
                    onClick={() => {
                      const nextToken = crmActions.regenerateApiKey(row.id);
                      setCopied(false);
                      setOneTimeReveal({ name: row.name, token: nextToken });
                    }}
                  >
                    Regenerate Demo Key
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-danger focus:text-danger"
                    onClick={() => setRevokeTarget(row)}
                  >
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Workspace API Keys (Demo)
          </h3>
          <p className="text-xs text-muted-foreground">
            Only masked key prefixes are retained in workspace state. Generated
            demo tokens are displayed once in memory only.
          </p>
        </div>
        <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Create API Key
        </Button>
      </div>

      <DataTable
        rows={[...apiKeys]}
        columns={columns}
        getRowId={(row) => row.id}
        onRowClick={(row) => setActiveKeyId(row.id)}
        ariaLabel="Developer API keys table"
      />

      <FormModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create Demo API Key"
        description="Provision scoped API key metadata for ConnectFlow REST endpoints."
        maxWidthClass="max-w-lg"
      >
        {createOpen ? (
          <CreateApiKeyForm
            onClose={() => setCreateOpen(false)}
            onCreated={(token, name) => {
              setCopied(false);
              setOneTimeReveal({ name, token });
            }}
          />
        ) : null}
      </FormModal>

      <FormModal
        open={Boolean(oneTimeReveal)}
        onOpenChange={(open) => {
          if (!open) setOneTimeReveal(null);
        }}
        title="Copy One-Time Demo Token"
        description="This simulated API token is displayed in memory only and is not saved in plaintext."
        maxWidthClass="max-w-lg"
      >
        {oneTimeReveal ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Demo token for <strong>{oneTimeReveal.name}</strong> will disappear
                once this dialog closes. Only its masked prefix is kept in the
                table.
              </span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-2.5">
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
                  <Check className="mr-1 h-3.5 w-3.5 text-primary" />
                ) : (
                  <Copy className="mr-1 h-3.5 w-3.5" />
                )}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <div className="flex justify-end">
              <Button type="button" onClick={() => setOneTimeReveal(null)}>
                Done
              </Button>
            </div>
          </div>
        ) : null}
      </FormModal>

      <SideDrawer
        open={Boolean(activeKey)}
        onOpenChange={(open) => {
          if (!open) setActiveKeyId(null);
        }}
        title={activeKey?.name ?? "API Key Details"}
        subtitle={activeKey ? `Prefix: ${activeKey.prefix}` : undefined}
        widthClass="w-full max-w-md"
        footer={
          activeKey && activeKey.status === "Active" ? (
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-danger hover:text-danger"
                onClick={() => setRevokeTarget(activeKey)}
              >
                <Ban className="mr-1.5 h-3.5 w-3.5" />
                Revoke Key
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const nextToken = crmActions.regenerateApiKey(activeKey.id);
                  setCopied(false);
                  setOneTimeReveal({ name: activeKey.name, token: nextToken });
                }}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Regenerate Token
              </Button>
            </div>
          ) : undefined
        }
      >
        {activeKey ? (
          <div className="space-y-5 text-xs">
            <div className="flex items-center justify-between">
              <StatusBadge
                label={activeKey.status}
                tone={keyStatusTone(activeKey.status)}
                withDot
              />
              <span className="font-mono text-muted-foreground">
                {activeKey.prefix}
              </span>
            </div>

            <p className="text-muted-foreground">{activeKey.description}</p>

            <div className="divide-y divide-border rounded-lg border border-border bg-card">
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Created By</span>
                <span className="font-medium text-foreground">
                  {activeKey.createdBy}
                </span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Created Date</span>
                <span className="font-medium text-foreground">
                  {activeKey.createdAt}
                </span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Expiration</span>
                <span className="font-medium text-foreground">
                  {activeKey.expiresAt}
                </span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-muted-foreground">Last Used</span>
                <span className="font-medium text-foreground">
                  {activeKey.lastUsed}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-semibold text-foreground">Granted Scopes</h4>
              <div className="flex flex-wrap gap-1.5">
                {activeKey.permissions.map((perm) => (
                  <Badge
                    key={perm}
                    variant="default"
                    className="font-mono text-[11px]"
                  >
                    {perm}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div />
        )}
      </SideDrawer>

      <ConfirmationDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title="Revoke API Key"
        description={`Revoking "${revokeTarget?.name}" immediately disables demo API authorization for this key prefix.`}
        confirmLabel="Revoke Key"
        destructive
        onConfirm={() => {
          if (!revokeTarget) return;
          crmActions.revokeApiKey(revokeTarget.id);
          toast({
            title: "API key revoked",
            description: `${revokeTarget.name} marked as Revoked.`,
          });
          setRevokeTarget(null);
        }}
      />
    </div>
  );
}
