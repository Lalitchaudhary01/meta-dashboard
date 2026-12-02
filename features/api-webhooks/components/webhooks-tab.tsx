"use client";

import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Activity,
  MoreHorizontal,
  Plus,
  Send,
  Trash2,
  Webhook,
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
import { WEBHOOK_EVENTS } from "@/config/admin-demo-data";
import { crmActions } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import { webhookFormSchema, type WebhookFormValues } from "../schemas/developers.schema";
import type { DeveloperWebhook, WebhookEventType } from "@/types/admin";

interface WebhooksTabProps {
  webhooks: readonly DeveloperWebhook[];
}

function WebhookFormInner({
  editingWebhook,
  onClose,
  onSaved,
}: {
  editingWebhook: DeveloperWebhook | null;
  onClose: () => void;
  onSaved: (webhook: DeveloperWebhook, isEdit: boolean) => void;
}) {
  const [selectedEvents, setSelectedEvents] = useState<WebhookEventType[]>(
    editingWebhook
      ? [...editingWebhook.events]
      : ["message.received", "message.delivered"]
  );
  const [eventError, setEventError] = useState<string | null>(null);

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

  const toggleEvent = (evt: WebhookEventType, checked: boolean) => {
    setEventError(null);
    setSelectedEvents((prev) =>
      checked ? [...prev, evt] : prev.filter((item) => item !== evt)
    );
  };

  const onSubmit = (values: WebhookFormValues) => {
    if (selectedEvents.length === 0) {
      setEventError("Select at least one webhook event subscription.");
      return;
    }

    if (editingWebhook) {
      crmActions.updateWebhook(editingWebhook.id, {
        name: values.name.trim(),
        endpointUrl: values.endpointUrl.trim(),
        events: selectedEvents,
        enabled: values.enabled,
      });
      onSaved(
        {
          ...editingWebhook,
          name: values.name.trim(),
          endpointUrl: values.endpointUrl.trim(),
          events: selectedEvents,
          enabled: values.enabled,
        },
        true
      );
    } else {
      const created = crmActions.createWebhook({
        name: values.name.trim(),
        endpointUrl: values.endpointUrl.trim(),
        events: selectedEvents,
        secretPlaceholder: "whsec_demo_••••••••••••new1",
        enabled: values.enabled,
      });
      onSaved(created, false);
    }
    onClose();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-foreground">
          Webhook Name
        </label>
        <Input
          placeholder="e.g. Order Status Callback"
          {...register("name")}
        />
        {errors.name ? (
          <p className="text-xs text-danger">{errors.name.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-foreground">
          Endpoint URL (HTTPS)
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
            Subscribed Events ({selectedEvents.length}/{WEBHOOK_EVENTS.length})
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="text-[11px] font-medium text-primary hover:underline"
              onClick={() => {
                setEventError(null);
                setSelectedEvents([...WEBHOOK_EVENTS]);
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
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {WEBHOOK_EVENTS.map((evt) => {
            const checked = selectedEvents.includes(evt);
            return (
              <label
                key={evt}
                className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 py-2 text-xs hover:bg-muted/30"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={(next) => toggleEvent(evt, next)}
                  ariaLabel={`Subscribe to ${evt}`}
                />
                <span className="font-mono text-[11px]">{evt}</span>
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
            Signing secret placeholder:{" "}
            <span className="font-mono">
              {editingWebhook?.secretPlaceholder ??
                "whsec_demo_••••••••••••new1"}
            </span>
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
          {editingWebhook ? "Save Webhook" : "Create Webhook"}
        </Button>
      </div>
    </form>
  );
}

export function WebhooksTab({ webhooks }: WebhooksTabProps) {
  const { toast } = useToast();

  const [modalState, setModalState] = useState<{
    open: boolean;
    editing: DeveloperWebhook | null;
  }>({ open: false, editing: null });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeveloperWebhook | null>(
    null
  );

  const activeWebhook = useMemo(
    () => webhooks.find((w) => w.id === activeId) ?? null,
    [webhooks, activeId]
  );

  const handleTestPing = (webhook: DeveloperWebhook) => {
    crmActions.testWebhookDelivery(webhook.id);
    toast({
      title: "Test webhook simulated",
      description: `Simulated HTTP 200 OK callback delivery to ${webhook.endpointUrl}.`,
      tone: "success",
    });
  };

  const columns: DataTableColumn<DeveloperWebhook>[] = [
    {
      id: "name",
      header: "Webhook",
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
          {row.events.slice(0, 2).map((evt) => (
            <Badge
              key={evt}
              variant="default"
              className="font-mono text-[10px]"
            >
              {evt}
            </Badge>
          ))}
          {row.events.length > 2 ? (
            <Badge variant="outline" className="text-[10px]">
              +{row.events.length - 2}
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: "enabled",
      header: "Status",
      render: (row) => (
        <StatusBadge
          label={row.enabled ? "Enabled" : "Disabled"}
          tone={row.enabled ? "success" : "neutral"}
          withDot
        />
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
      id: "lastDelivery",
      header: "Last Delivery",
      headerClassName: "hidden xl:table-cell",
      cellClassName: "hidden xl:table-cell text-muted-foreground",
      render: (row) => <span className="text-xs">{row.lastDelivery}</span>,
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
              <DropdownMenuItem onClick={() => setActiveId(row.id)}>
                View Deliveries
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleTestPing(row)}>
                Send Test Ping
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setModalState({ open: true, editing: row })}
              >
                Edit Webhook
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  crmActions.updateWebhook(row.id, { enabled: !row.enabled });
                  toast({
                    title: row.enabled
                      ? "Webhook disabled"
                      : "Webhook enabled",
                    description: `${row.name} updated.`,
                  });
                }}
              >
                {row.enabled ? "Disable" : "Enable"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-danger focus:text-danger"
                onClick={() => setDeleteTarget(row)}
              >
                Delete Webhook
              </DropdownMenuItem>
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
            Webhook Endpoints (Demo Simulation)
          </h3>
          <p className="text-xs text-muted-foreground">
            Subscribe external HTTPS endpoints to messaging, contact, and
            campaign lifecycle events.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => setModalState({ open: true, editing: null })}
        >
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Add Webhook
        </Button>
      </div>

      <DataTable
        rows={[...webhooks]}
        columns={columns}
        getRowId={(row) => row.id}
        onRowClick={(row) => setActiveId(row.id)}
        ariaLabel="Configured webhooks table"
      />

      <FormModal
        open={modalState.open}
        onOpenChange={(open) => {
          if (!open) setModalState({ open: false, editing: null });
        }}
        title={modalState.editing ? "Edit Webhook Endpoint" : "Create Webhook"}
        description="Select events and HTTPS endpoint for signed webhook callback simulation."
        maxWidthClass="max-w-xl"
      >
        {modalState.open ? (
          <WebhookFormInner
            key={modalState.editing?.id ?? "new"}
            editingWebhook={modalState.editing}
            onClose={() => setModalState({ open: false, editing: null })}
            onSaved={(wh, isEdit) => {
              toast({
                title: isEdit ? "Webhook updated" : "Webhook created",
                description: `${wh.name} (${wh.events.length} events) saved.`,
                tone: "success",
              });
            }}
          />
        ) : null}
      </FormModal>

      <SideDrawer
        open={Boolean(activeWebhook)}
        onOpenChange={(open) => {
          if (!open) setActiveId(null);
        }}
        title={activeWebhook?.name ?? "Webhook Details"}
        subtitle={activeWebhook?.endpointUrl}
        widthClass="w-full max-w-lg"
        footer={
          activeWebhook ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-danger hover:text-danger"
                onClick={() => setDeleteTarget(activeWebhook)}
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Delete
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setModalState({ open: true, editing: activeWebhook })
                  }
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleTestPing(activeWebhook)}
                >
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                  Test Webhook (Demo)
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {activeWebhook ? (
          <div className="space-y-5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <StatusBadge
                label={activeWebhook.enabled ? "Enabled" : "Disabled"}
                tone={activeWebhook.enabled ? "success" : "neutral"}
                withDot
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  crmActions.updateWebhook(activeWebhook.id, {
                    enabled: !activeWebhook.enabled,
                  });
                }}
              >
                {activeWebhook.enabled ? "Disable Hook" : "Enable Hook"}
              </Button>
            </div>

            <div className="divide-y divide-border rounded-lg border border-border bg-card">
              <div className="flex justify-between gap-2 px-3 py-2">
                <span className="text-muted-foreground">Signing Secret</span>
                <span className="font-mono text-foreground">
                  {activeWebhook.secretPlaceholder}
                </span>
              </div>
              <div className="flex justify-between gap-2 px-3 py-2">
                <span className="text-muted-foreground">Success Rate</span>
                <span className="font-medium tabular-nums text-foreground">
                  {activeWebhook.successRate.toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between gap-2 px-3 py-2">
                <span className="text-muted-foreground">Last Delivery</span>
                <span className="font-medium text-foreground">
                  {activeWebhook.lastDelivery}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-semibold text-foreground">
                Subscribed Events
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {activeWebhook.events.map((evt) => (
                  <Badge
                    key={evt}
                    variant="default"
                    className="font-mono text-[11px]"
                  >
                    {evt}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="flex items-center gap-1.5 font-semibold text-foreground">
                <Activity className="h-3.5 w-3.5 text-primary" />
                Recent Delivery Logs (Demo)
              </h4>
              {activeWebhook.deliveries.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-muted-foreground">
                  No delivery attempts recorded yet. Click Test Webhook to
                  simulate a delivery log.
                </div>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border bg-card">
                  {activeWebhook.deliveries.map((log) => (
                    <div key={log.id} className="space-y-1 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium text-foreground">
                          {log.event}
                        </span>
                        <StatusBadge
                          label={`HTTP ${log.statusCode}`}
                          tone={
                            log.statusCode >= 200 && log.statusCode < 300
                              ? "success"
                              : "danger"
                          }
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>
                          {log.durationMs} ms • Retries: {log.retryCount}
                        </span>
                        <span>{log.timestamp}</span>
                      </div>
                      {log.error ? (
                        <p className="text-[11px] text-danger">{log.error}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div />
        )}
      </SideDrawer>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Webhook"
        description={`Delete "${deleteTarget?.name}" and stop simulated event deliveries?`}
        confirmLabel="Delete Webhook"
        destructive
        onConfirm={() => {
          if (!deleteTarget) return;
          crmActions.deleteWebhook(deleteTarget.id);
          if (activeId === deleteTarget.id) setActiveId(null);
          toast({
            title: "Webhook deleted",
            description: `${deleteTarget.name} was removed.`,
          });
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
