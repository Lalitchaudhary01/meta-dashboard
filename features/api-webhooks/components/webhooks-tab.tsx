"use client";

import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Activity,
  Check,
  Copy,
  KeyRound,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Trash2,
  Webhook,
} from "lucide-react";
import { Controller, useForm } from "react-hook-form";

import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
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
import { useToast } from "@/providers/toast-provider";
import { createWebhookEndpointAction } from "../actions/create-webhook-endpoint.action";
import { deleteWebhookEndpointAction } from "../actions/delete-webhook-endpoint.action";
import { getWebhookDeliveryAction } from "../actions/get-webhook-delivery.action";
import { getWebhookEndpointAction } from "../actions/get-webhook-endpoint.action";
import { replayWebhookDeliveryAction } from "../actions/replay-webhook-delivery.action";
import { rotateWebhookSecretAction } from "../actions/rotate-webhook-secret.action";
import { testWebhookEndpointAction } from "../actions/test-webhook-endpoint.action";
import { updateWebhookEndpointAction } from "../actions/update-webhook-endpoint.action";
import {
  CONNECTFLOW_WEBHOOK_EVENT_CATALOG,
  type ConnectFlowWebhookEventId,
} from "../constants/webhook-events";
import {
  webhookFormSchema,
  type WebhookFormValues,
} from "../schemas/developers.schema";
import type {
  WebhookDeliveryDTO,
  WebhookEndpointSummaryDTO,
} from "../types/developers.types";

interface WebhooksTabProps {
  webhooks: readonly WebhookEndpointSummaryDTO[];
  deliveries: readonly WebhookDeliveryDTO[];
  onRefresh: () => void;
}

function WebhookFormInner({
  editingWebhook,
  onClose,
  onSaved,
}: {
  editingWebhook: WebhookEndpointSummaryDTO | null;
  onClose: () => void;
  onSaved: (secretOnce?: string, name?: string) => void;
}) {
  const { toast } = useToast();
  const [selectedEvents, setSelectedEvents] = useState<string[]>(
    editingWebhook
      ? [...editingWebhook.subscribedEvents]
      : ["message.received", "message.sent", "message.delivered"]
  );
  const [eventError, setEventError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<WebhookFormValues>({
    resolver: zodResolver(webhookFormSchema),
    defaultValues: {
      name: editingWebhook?.name ?? "",
      endpointUrl: editingWebhook?.endpointUrl ?? "",
      enabled: editingWebhook?.enabled ?? true,
    },
  });

  const toggleEvent = (evt: string, checked: boolean) => {
    setEventError(null);
    setSelectedEvents((prev) =>
      checked ? [...prev, evt] : prev.filter((item) => item !== evt)
    );
  };

  const onSubmit = async (values: WebhookFormValues) => {
    setServerError(null);
    if (selectedEvents.length === 0) {
      setEventError("Select at least one webhook event subscription.");
      return;
    }

    if (editingWebhook) {
      const res = await updateWebhookEndpointAction({
        id: editingWebhook.id,
        name: values.name.trim(),
        endpointUrl: values.endpointUrl.trim(),
        events: selectedEvents,
        enabled: values.enabled,
      });
      if (!res.success) {
        const msg = res.error ?? "Failed to update webhook endpoint.";
        setServerError(msg);
        toast({ title: "Update failed", description: msg, tone: "danger" });
        return;
      }
      onClose();
      onSaved(undefined, values.name.trim());
      return;
    }

    const res = await createWebhookEndpointAction({
      name: values.name.trim(),
      endpointUrl: values.endpointUrl.trim(),
      events: selectedEvents,
      enabled: values.enabled,
    });
    if (!res.success || !res.data) {
      const msg = res.error ?? "Failed to create webhook endpoint.";
      setServerError(msg);
      toast({ title: "Creation failed", description: msg, tone: "danger" });
      return;
    }

    onClose();
    onSaved(res.data.oneTimeSigningSecret, res.data.endpoint.name);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {serverError ? (
        <div className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-xs text-danger">
          {serverError}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-foreground">
          Webhook Name
        </label>
        <Input
          placeholder="e.g. CRM Event Pipeline"
          {...register("name")}
        />
        {errors.name ? (
          <p className="text-xs text-danger">{errors.name.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-foreground">
          Public HTTPS Endpoint URL
        </label>
        <Input
          placeholder="https://api.yourdomain.com/webhooks/connectflow"
          {...register("endpointUrl")}
        />
        {errors.endpointUrl ? (
          <p className="text-xs text-danger">{errors.endpointUrl.message}</p>
        ) : null}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-foreground">
            Subscribed Events ({selectedEvents.length}/
            {CONNECTFLOW_WEBHOOK_EVENT_CATALOG.length})
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="text-[11px] font-medium text-primary hover:underline"
              onClick={() => {
                setEventError(null);
                setSelectedEvents(
                  CONNECTFLOW_WEBHOOK_EVENT_CATALOG.map((e) => e.id)
                );
              }}
            >
              Select all
            </button>
            <button
              type="button"
              className="text-[11px] text-muted-foreground hover:underline"
              onClick={() => setSelectedEvents([])}
            >
              Clear
            </button>
          </div>
        </div>
        <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {CONNECTFLOW_WEBHOOK_EVENT_CATALOG.map((evt) => {
            const checked = selectedEvents.includes(evt.id);
            return (
              <label
                key={evt.id}
                className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 py-2 text-xs hover:bg-muted/30"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={(next) => toggleEvent(evt.id, next)}
                  ariaLabel={`Subscribe to ${evt.id}`}
                />
                <span className="font-mono text-[11px]">{evt.id}</span>
              </label>
            );
          })}
        </div>
        {eventError ? (
          <p className="text-xs text-danger">{eventError}</p>
        ) : null}
      </div>

      <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2.5">
        <div>
          <p className="text-xs font-medium text-foreground">
            Enable Webhook Endpoint
          </p>
          <p className="text-[11px] text-muted-foreground">
            {editingWebhook
              ? `Signing secret: ${editingWebhook.secretMasked}`
              : "A fresh AES-256-GCM encrypted signing secret is generated on creation."}
          </p>
        </div>
        <Controller
          control={control}
          name="enabled"
          render={({ field }) => (
            <Checkbox
              checked={field.value}
              onCheckedChange={field.onChange}
              ariaLabel="Enable webhook"
            />
          )}
        />
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          <Webhook className="mr-1.5 h-3.5 w-3.5" />
          {isSubmitting
            ? "Saving..."
            : editingWebhook
              ? "Save Endpoint"
              : "Create Endpoint"}
        </Button>
      </div>
    </form>
  );
}

export function WebhooksTab({
  webhooks,
  deliveries,
  onRefresh,
}: WebhooksTabProps) {
  const { toast } = useToast();

  const [modalState, setModalState] = useState<{
    open: boolean;
    editing: WebhookEndpointSummaryDTO | null;
  }>({ open: false, editing: null });
  const [oneTimeSecret, setOneTimeSecret] = useState<{
    name: string;
    secret: string;
  } | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [activeHookId, setActiveHookId] = useState<string | null>(null);
  const [hookDeliveries, setHookDeliveries] = useState<WebhookDeliveryDTO[]>([]);
  const [loadingHookDetails, setLoadingHookDetails] = useState(false);

  const [inspectedDelivery, setInspectedDelivery] =
    useState<WebhookDeliveryDTO | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<WebhookEndpointSummaryDTO | null>(null);
  const [rotateTarget, setRotateTarget] =
    useState<WebhookEndpointSummaryDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const activeWebhook = useMemo(
    () => webhooks.find((w) => w.id === activeHookId) ?? null,
    [webhooks, activeHookId]
  );

  const openHookDetails = (hookId: string) => {
    setActiveHookId(hookId);
    setHookDeliveries([]);
    setLoadingHookDetails(true);
    void getWebhookEndpointAction({ id: hookId }).then((res) => {
      setLoadingHookDetails(false);
      if (res.success && res.data) {
        setHookDeliveries(res.data.recentDeliveries);
      }
    });
  };

  const handleCopySecret = async (secret: string) => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopiedSecret(true);
      toast({
        title: "Signing secret copied",
        description: "Store this HMAC signing secret securely.",
        tone: "success",
      });
    } catch {
      toast({
        title: "Copy manually",
        description: "Select and copy the signing secret shown above.",
        tone: "info",
      });
    }
  };

  const handleTestPing = async (webhook: WebhookEndpointSummaryDTO) => {
    const res = await testWebhookEndpointAction({
      id: webhook.id,
      eventType: "webhook.test",
    });
    if (!res.success || !res.data) {
      toast({
        title: "Test dispatch failed",
        description: res.error ?? "Unable to enqueue test webhook.",
        tone: "danger",
      });
      return;
    }
    onRefresh();
    toast({
      title: res.data.queuedViaRedis
        ? "Test webhook queued in BullMQ"
        : "Test webhook persisted cleanly",
      description: res.data.queuedViaRedis
        ? `Async delivery queued for ${webhook.endpointUrl}.`
        : "Saved delivery record in PostgreSQL (configure REDIS_URL for live BullMQ worker pickup).",
      tone: "success",
    });
  };

  const handleToggleEnabled = async (webhook: WebhookEndpointSummaryDTO) => {
    const res = await updateWebhookEndpointAction({
      id: webhook.id,
      enabled: !webhook.enabled,
    });
    if (!res.success) {
      toast({
        title: "Toggle failed",
        description: res.error ?? "Could not change webhook status.",
        tone: "danger",
      });
      return;
    }
    onRefresh();
    toast({
      title: webhook.enabled ? "Webhook disabled" : "Webhook enabled",
      tone: "info",
    });
  };

  const handleRotateSecret = async () => {
    if (!rotateTarget) return;
    setBusy(true);
    const res = await rotateWebhookSecretAction({ id: rotateTarget.id });
    setBusy(false);
    if (!res.success || !res.data) {
      toast({
        title: "Secret rotation failed",
        description: res.error ?? "Could not rotate signing secret.",
        tone: "danger",
      });
      return;
    }
    setCopiedSecret(false);
    setOneTimeSecret({
      name: rotateTarget.name,
      secret: res.data.oneTimeSigningSecret,
    });
    setRotateTarget(null);
    onRefresh();
    toast({
      title: "Signing secret rotated",
      description: "Copy the new secret now; future callbacks use this key.",
      tone: "success",
    });
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    const res = await deleteWebhookEndpointAction({ id: deleteTarget.id });
    setBusy(false);
    if (!res.success) {
      toast({
        title: "Delete failed",
        description: res.error ?? "Could not remove webhook endpoint.",
        tone: "danger",
      });
      return;
    }
    setDeleteTarget(null);
    onRefresh();
    toast({ title: "Webhook endpoint deleted", tone: "info" });
  };

  const handleInspectDelivery = async (deliveryRecordId: string) => {
    const res = await getWebhookDeliveryAction({ deliveryId: deliveryRecordId });
    if (res.success && res.data) {
      setInspectedDelivery(res.data);
    } else {
      toast({
        title: "Failed to load delivery",
        description: res.error ?? "Could not retrieve delivery payload.",
        tone: "danger",
      });
    }
  };

  const handleReplayDelivery = async (deliveryRecordId: string) => {
    const res = await replayWebhookDeliveryAction({ deliveryId: deliveryRecordId });
    if (!res.success || !res.data) {
      toast({
        title: "Replay failed",
        description: res.error ?? "Could not schedule delivery replay.",
        tone: "danger",
      });
      return;
    }
    onRefresh();
    if (activeHookId) {
      const hookRes = await getWebhookEndpointAction({ id: activeHookId });
      if (hookRes.success && hookRes.data) {
        setHookDeliveries(hookRes.data.recentDeliveries);
      }
    }
    setInspectedDelivery(null);
    toast({
      title: "Delivery queued for replay",
      description: res.data.queuedViaRedis
        ? "Re-enqueued onto BullMQ outbound webhook worker."
        : "Reset to PENDING in PostgreSQL for worker dispatch.",
      tone: "success",
    });
  };

  const columns: DataTableColumn<WebhookEndpointSummaryDTO>[] = [
    {
      id: "name",
      header: "Endpoint",
      render: (row) => (
        <div className="max-w-xs">
          <p className="font-medium text-foreground">{row.name}</p>
          <p className="truncate font-mono text-[11px] text-muted-foreground">
            {row.endpointUrl}
          </p>
        </div>
      ),
    },
    {
      id: "events",
      header: "Subscribed Events",
      headerClassName: "hidden lg:table-cell",
      cellClassName: "hidden lg:table-cell",
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.subscribedEvents.slice(0, 2).map((evt: ConnectFlowWebhookEventId) => (
            <Badge key={evt} variant="default" className="font-mono text-[10px]">
              {evt}
            </Badge>
          ))}
          {row.subscribedEvents.length > 2 ? (
            <Badge variant="outline" className="text-[10px]">
              +{row.subscribedEvents.length - 2}
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: "enabled",
      header: "Health",
      render: (row) => (
        <div className="flex flex-col gap-0.5">
          <StatusBadge
            label={
              row.autoDisabledAt
                ? "Auto-Disabled"
                : row.enabled
                  ? "Enabled"
                  : "Disabled"
            }
            tone={
              row.autoDisabledAt
                ? "danger"
                : row.enabled
                  ? "success"
                  : "neutral"
            }
            withDot
          />
          {row.consecutiveFailures > 0 ? (
            <span className="text-[10px] text-danger">
              {row.consecutiveFailures} consecutive failure(s)
            </span>
          ) : null}
        </div>
      ),
    },
    {
      id: "successRate",
      header: "Success Rate",
      align: "right",
      headerClassName: "hidden md:table-cell",
      cellClassName: "hidden md:table-cell",
      render: (row) => (
        <span className="font-medium tabular-nums text-foreground">
          {row.successRate.toFixed(1)}%
        </span>
      ),
    },
    {
      id: "totalDeliveries",
      header: "Deliveries",
      align: "right",
      headerClassName: "hidden xl:table-cell",
      cellClassName: "hidden xl:table-cell text-muted-foreground",
      render: (row) => (
        <span className="tabular-nums text-xs">{row.totalDeliveries}</span>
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
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => openHookDetails(row.id)}>
                <Activity className="mr-2 h-3.5 w-3.5" />
                View Deliveries
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleTestPing(row)}>
                <Send className="mr-2 h-3.5 w-3.5" />
                Send Test Webhook
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setModalState({ open: true, editing: row })}
              >
                Edit Endpoint &amp; Events
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleToggleEnabled(row)}>
                {row.enabled ? "Disable Endpoint" : "Enable Endpoint"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setRotateTarget(row)}>
                <KeyRound className="mr-2 h-3.5 w-3.5" />
                Rotate Signing Secret
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-danger focus:text-danger"
                onClick={() => setDeleteTarget(row)}
              >
                <Trash2 className="mr-2 h-3.5 w-3.5" />
                Delete Endpoint
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const deliveryColumns: DataTableColumn<WebhookDeliveryDTO>[] = [
    {
      id: "webhookName",
      header: "Endpoint / Event",
      render: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.webhookName}</p>
          <code className="font-mono text-[11px] text-muted-foreground">
            {row.eventType}
          </code>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge
            label={row.status}
            tone={
              row.status === "SUCCESS"
                ? "success"
                : row.status === "FAILED"
                  ? "danger"
                  : "warning"
            }
            withDot
          />
          {row.isDeadLetter ? (
            <Badge variant="danger" className="text-[10px]">
              DLQ
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: "responseCode",
      header: "HTTP / Attempts",
      render: (row) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.responseCode ? `HTTP ${row.responseCode}` : "—"} · {row.attemptCount} try
        </span>
      ),
    },
    {
      id: "createdAt",
      header: "Timestamp",
      render: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.createdAt.replace("T", " ").slice(0, 19)}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      align: "right",
      render: (row) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => handleInspectDelivery(row.id)}
          >
            Inspect
          </Button>
          {row.status === "FAILED" ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleReplayDelivery(row.id)}
            >
              <RotateCcw className="mr-1 h-3 w-3" />
              Replay
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5">
        <p className="text-xs text-muted-foreground">
          Outbound payloads are signed via <code className="font-mono">X-ConnectFlow-Signature-256</code> and protected against SSRF &amp; redirects.
        </p>
        <Button
          type="button"
          size="sm"
          onClick={() => setModalState({ open: true, editing: null })}
        >
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Add Webhook Endpoint
        </Button>
      </div>

      {oneTimeSecret ? (
        <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-primary" />
              <p className="text-xs font-semibold text-foreground">
                Signing Secret for &ldquo;{oneTimeSecret.name}&rdquo; — Copy Now (Shown Once)
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOneTimeSecret(null)}
            >
              Dismiss
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <code className="flex-1 break-all font-mono text-xs text-foreground">
              {oneTimeSecret.secret}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleCopySecret(oneTimeSecret.secret)}
            >
              {copiedSecret ? (
                <Check className="mr-1.5 h-3.5 w-3.5 text-primary" />
              ) : (
                <Copy className="mr-1.5 h-3.5 w-3.5" />
              )}
              {copiedSecret ? "Copied" : "Copy Secret"}
            </Button>
          </div>
        </div>
      ) : null}

      {webhooks.length === 0 ? (
        <EmptyState
          icon={Webhook}
          title="No webhook endpoints configured"
          description="Register a public HTTPS receiver to subscribe to real-time ConnectFlow events."
        />
      ) : (
        <DataTable<WebhookEndpointSummaryDTO>
          rows={webhooks}
          columns={columns}
          getRowId={(r) => r.id}
          onRowClick={(r) => openHookDetails(r.id)}
          ariaLabel="Webhook endpoints table"
        />
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">
            Recent Webhook Deliveries
          </h3>
          <Button type="button" variant="outline" size="sm" onClick={onRefresh}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>

        {deliveries.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No webhook deliveries recorded yet"
            description="Deliveries appear here once subscribed CRM, messaging, campaign, or billing events occur."
          />
        ) : (
          <DataTable<WebhookDeliveryDTO>
            rows={deliveries}
            columns={deliveryColumns}
            getRowId={(r) => r.id}
            onRowClick={(r) => handleInspectDelivery(r.id)}
            ariaLabel="Webhook deliveries table"
          />
        )}
      </div>

      <FormModal
        open={modalState.open}
        onOpenChange={(open) => setModalState((prev) => ({ ...prev, open }))}
        title={
          modalState.editing
            ? `Edit ${modalState.editing.name}`
            : "Create Webhook Endpoint"
        }
        description="Configure a public HTTPS endpoint and event subscriptions."
        maxWidthClass="max-w-2xl"
      >
        <WebhookFormInner
          editingWebhook={modalState.editing}
          onClose={() => setModalState({ open: false, editing: null })}
          onSaved={(secret, name) => {
            if (secret && name) {
              setCopiedSecret(false);
              setOneTimeSecret({ name, secret });
            }
            onRefresh();
            toast({
              title: modalState.editing
                ? "Webhook endpoint updated"
                : "Webhook endpoint created",
              tone: "success",
            });
          }}
        />
      </FormModal>

      <SideDrawer
        open={Boolean(activeWebhook)}
        onOpenChange={(open) => {
          if (!open) setActiveHookId(null);
        }}
        title={activeWebhook?.name ?? "Webhook Details"}
        subtitle={activeWebhook?.endpointUrl}
        footer={
          activeWebhook ? (
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleTestPing(activeWebhook)}
              >
                <Send className="mr-1.5 h-3.5 w-3.5" />
                Send Test Ping
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const hook = activeWebhook;
                  setActiveHookId(null);
                  setRotateTarget(hook);
                }}
              >
                Rotate Secret
              </Button>
            </div>
          ) : undefined
        }
      >
        {activeWebhook ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3">
              <div>
                <p className="text-[11px] text-muted-foreground">Signing Secret</p>
                <p className="mt-0.5 font-mono">{activeWebhook.secretMasked}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Last Status</p>
                <p className="mt-0.5 font-semibold">
                  {activeWebhook.lastStatusCode
                    ? `HTTP ${activeWebhook.lastStatusCode}`
                    : "None yet"}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-foreground">
                Recent Endpoint Deliveries
              </p>
              {loadingHookDetails ? (
                <p className="text-muted-foreground">Loading delivery history...</p>
              ) : hookDeliveries.length === 0 ? (
                <p className="text-muted-foreground">
                  No deliveries recorded for this endpoint yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {hookDeliveries.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between rounded-lg border border-border p-2.5"
                    >
                      <div>
                        <code className="font-mono text-[11px] font-medium">
                          {d.eventType}
                        </code>
                        <p className="text-[10px] text-muted-foreground">
                          {d.createdAt.replace("T", " ").slice(0, 19)} ·{" "}
                          {d.responseCode ? `HTTP ${d.responseCode}` : d.status}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleInspectDelivery(d.id)}
                        >
                          Inspect
                        </Button>
                        {d.status === "FAILED" ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleReplayDelivery(d.id)}
                          >
                            Replay
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </SideDrawer>

      <SideDrawer
        open={Boolean(inspectedDelivery)}
        onOpenChange={(open) => {
          if (!open) setInspectedDelivery(null);
        }}
        title={
          inspectedDelivery
            ? `Delivery ${inspectedDelivery.deliveryId ?? inspectedDelivery.id.slice(0, 8)}`
            : "Delivery Attempt"
        }
        subtitle={
          inspectedDelivery
            ? `${inspectedDelivery.eventType} -> ${inspectedDelivery.endpointUrl}`
            : undefined
        }
        footer={
          inspectedDelivery && inspectedDelivery.status === "FAILED" ? (
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => handleReplayDelivery(inspectedDelivery.id)}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Replay Failed Delivery
              </Button>
            </div>
          ) : undefined
        }
      >
        {inspectedDelivery ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3">
              <div>
                <p className="text-[11px] text-muted-foreground">Status</p>
                <p className="mt-0.5 font-semibold">{inspectedDelivery.status}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Response</p>
                <p className="mt-0.5 font-mono">
                  {inspectedDelivery.responseCode
                    ? `HTTP ${inspectedDelivery.responseCode}`
                    : "Pending / Error"}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Attempts</p>
                <p className="mt-0.5 font-semibold">
                  {inspectedDelivery.attemptCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Latency</p>
                <p className="mt-0.5 font-semibold">
                  {inspectedDelivery.durationMs
                    ? `${inspectedDelivery.durationMs}ms`
                    : "—"}
                </p>
              </div>
            </div>

            {inspectedDelivery.errorMessage ? (
              <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
                <p className="font-semibold text-danger">Error</p>
                <p className="mt-1 font-mono text-[11px]">
                  {inspectedDelivery.errorMessage}
                </p>
              </div>
            ) : null}

            {inspectedDelivery.responseSnippet ? (
              <div className="space-y-1">
                <p className="font-semibold text-foreground">Response Body Snippet</p>
                <pre className="overflow-x-auto rounded-lg border border-border bg-muted/40 p-2.5 font-mono text-[11px]">
                  {inspectedDelivery.responseSnippet}
                </pre>
              </div>
            ) : null}

            {inspectedDelivery.payload ? (
              <div className="space-y-1">
                <p className="font-semibold text-foreground">Signed Event Payload</p>
                <pre className="max-h-64 overflow-auto rounded-lg border border-border bg-muted/40 p-2.5 font-mono text-[11px]">
                  {JSON.stringify(inspectedDelivery.payload, null, 2)}
                </pre>
              </div>
            ) : null}
          </div>
        ) : null}
      </SideDrawer>

      <ConfirmationDialog
        open={Boolean(rotateTarget)}
        onOpenChange={(open) => {
          if (!open) setRotateTarget(null);
        }}
        title="Rotate Signing Secret?"
        description={`A new AES-256-GCM encrypted signing secret will replace "${rotateTarget?.name}"'s current secret immediately.`}
        confirmLabel={busy ? "Rotating..." : "Rotate Secret"}
        onConfirm={handleRotateSecret}
      />

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Webhook Endpoint?"
        description={`Remove "${deleteTarget?.name}" and stop dispatching future events to ${deleteTarget?.endpointUrl}?`}
        confirmLabel={busy ? "Deleting..." : "Delete"}
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
