"use client";

import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormModal } from "@/components/shared/form-modal";
import { TemplatePreview } from "@/components/shared/template-preview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { scheduledMessageSchema, type ScheduledMessageFormValues } from "../schemas/scheduled.schema";
import { SCHEDULED_TIMEZONES } from "../constants/scheduled.constants";
import type { ScheduledReadiness } from "../types/scheduled.types";
import { formatFullPhone } from "@/features/contacts";
import { resolveGroupMembers } from "@/features/contact-groups";
import { useCrmState } from "@/lib/crm-store";
import { renderManagedTemplateBody } from "@/lib/utils";
import { cn } from "@/lib/utils";
import type { Contact, ContactGroup } from "@/types/crm";
import type { ManagedTemplate, ScheduledMessage } from "@/types/modules";

interface ScheduleMessageModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingMessage?: ScheduledMessage | null;
  contacts: readonly Contact[];
  groups: readonly ContactGroup[];
  templates: readonly ManagedTemplate[];
  readiness?: ScheduledReadiness;
  onSave: (payload: Omit<ScheduledMessage, "id" | "createdBy" | "activities">) => void;
}

export function ScheduleMessageModal({
  open,
  onOpenChange,
  editingMessage,
  contacts,
  groups,
  templates,
  readiness,
  onSave,
}: ScheduleMessageModalProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={editingMessage ? "Edit Scheduled Message" : "Schedule WhatsApp Message"}
      description="Schedule a WhatsApp message with timezone-aware BullMQ delivery."
      maxWidthClass="max-w-2xl"
    >
      {open ? (
        <ScheduleMessageFormContent
          key={editingMessage?.id ?? "new"}
          editingMessage={editingMessage}
          contacts={contacts}
          groups={groups}
          templates={templates}
          readiness={readiness}
          onClose={() => onOpenChange(false)}
          onSave={onSave}
        />
      ) : null}
    </FormModal>
  );
}

function ScheduleMessageFormContent({
  editingMessage,
  contacts,
  groups,
  templates,
  readiness,
  onClose,
  onSave,
}: {
  editingMessage?: ScheduledMessage | null;
  contacts: readonly Contact[];
  groups: readonly ContactGroup[];
  templates: readonly ManagedTemplate[];
  readiness?: ScheduledReadiness;
  onClose: () => void;
  onSave: ScheduleMessageModalProps["onSave"];
}) {
  const approvedTemplates = useMemo(
    () => templates.filter((t) => t.status === "Approved"),
    [templates]
  );

  const [variableMappings, setVariableMappings] = useState<
    Record<string, string>
  >(
    editingMessage?.variableMappings ?? {
      "1": "{{contact.name}}",
      "2": "#ORD-2048",
      "3": "ConnectFlow",
    }
  );

  const form = useForm<ScheduledMessageFormValues>({
    resolver: zodResolver(scheduledMessageSchema),
    defaultValues: editingMessage
      ? {
          recipientType: editingMessage.recipientType,
          contactId: editingMessage.contactId ?? contacts[0]?.id ?? "",
          groupId: editingMessage.groupId ?? groups[0]?.id ?? "",
          messageType: editingMessage.messageType,
          templateId:
            editingMessage.templateId ?? approvedTemplates[0]?.id ?? "",
          customBody: editingMessage.messagePreview,
          scheduleMode: "later",
          scheduledDate: editingMessage.scheduledDate,
          scheduledTime: editingMessage.scheduledTime,
          timezone: editingMessage.timezone,
          internalNotes: editingMessage.internalNotes,
        }
      : {
          recipientType: "contact",
          contactId: contacts[0]?.id ?? "",
          groupId: groups[0]?.id ?? "",
          messageType: "Template",
          templateId: approvedTemplates[0]?.id ?? "",
          customBody: "",
          scheduleMode: "later",
          scheduledDate: "2026-12-06",
          scheduledTime: "10:00",
          timezone: "Asia/Kolkata",
          internalNotes: "",
        },
  });

  const { whatsappAccounts } = useCrmState();
  const [whatsappAccountId, setWhatsappAccountId] = useState<string>(
    editingMessage?.whatsappAccountId ??
      whatsappAccounts.find((a) => a.connectionStatus === "Connected")?.id ??
      whatsappAccounts[0]?.id ??
      ""
  );
  const [saveAsDraftMode, setSaveAsDraftMode] = useState<boolean>(
    editingMessage?.status === "Draft" ||
      Boolean(readiness && !readiness.canScheduleLive)
  );

  const recipientType = useWatch({ control: form.control, name: "recipientType" });
  const contactId = useWatch({ control: form.control, name: "contactId" });
  const groupId = useWatch({ control: form.control, name: "groupId" });
  const messageType = useWatch({ control: form.control, name: "messageType" });
  const templateId = useWatch({ control: form.control, name: "templateId" });

  const selectedTemplate = approvedTemplates.find((t) => t.id === templateId);
  const selectedContact = contacts.find((c) => c.id === contactId);
  const selectedGroup = groups.find((g) => g.id === groupId);

  const resolvedSamples = useMemo(() => {
    const out: Record<string, string> = {};
    Object.entries(variableMappings).forEach(([k, v]) => {
      out[k] = v.replace(
        /\{\{contact\.name\}\}/gi,
        selectedContact?.name ?? "Customer"
      );
    });
    return out;
  }, [variableMappings, selectedContact]);

  function handleSubmit(values: ScheduledMessageFormValues) {
    const isGroup = values.recipientType === "group";
    const groupMembers = selectedGroup
      ? resolveGroupMembers(selectedGroup, contacts)
      : [];

    const recipientName = isGroup
      ? selectedGroup?.name ?? "Group"
      : selectedContact?.name ?? "Contact";

    const phoneNumber = isGroup
      ? `${groupMembers.length} group contacts`
      : selectedContact
        ? formatFullPhone(selectedContact.countryCode, selectedContact.phone)
        : "—";

    const preview =
      values.messageType === "Template" && selectedTemplate
        ? renderManagedTemplateBody(selectedTemplate.body, resolvedSamples)
        : values.customBody;

    onSave({
      recipientType: values.recipientType,
      contactId: isGroup ? undefined : values.contactId,
      groupId: isGroup ? values.groupId : undefined,
      whatsappAccountId: whatsappAccountId || undefined,
      recipientName,
      phoneNumber,
      messageType: values.messageType,
      templateId:
        values.messageType === "Template" ? selectedTemplate?.id : undefined,
      templateName:
        values.messageType === "Template" ? selectedTemplate?.name : undefined,
      variableMappings,
      messagePreview: preview,
      scheduledDate: values.scheduledDate,
      scheduledTime: values.scheduledTime,
      timezone: values.timezone,
      status: saveAsDraftMode ? "Draft" : "Scheduled",
      internalNotes: values.internalNotes,
    });
    onClose();
  }

  return (
    <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
      {readiness && !readiness.canScheduleLive ? (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs text-foreground">
          <p className="font-semibold">Live dispatch unavailable</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {readiness.reason ??
              "Configure Meta Cloud API credentials and REDIS_URL before scheduling live messages. You can still save schedules as Drafts."}
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <label className="text-xs font-medium text-foreground">
            WhatsApp Business Account
          </label>
          <Select
            value={whatsappAccountId}
            onChange={(e) => setWhatsappAccountId(e.target.value)}
            className="text-xs"
          >
            {whatsappAccounts.length === 0 ? (
              <option value="">Default Workspace WhatsApp Account</option>
            ) : (
              whatsappAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.displayName} ({acc.phoneNumber} · {acc.connectionStatus})
                </option>
              ))
            )}
          </Select>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-foreground">
            Recipient Target
          </label>
          <Select {...form.register("recipientType")} className="text-xs">
            <option value="contact">Individual Contact</option>
          </Select>
        </div>

        {recipientType === "contact" ? (
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              Select Contact
            </label>
            <Select {...form.register("contactId")} className="text-xs">
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.optInStatus})
                </option>
              ))}
            </Select>
          </div>
        ) : (
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              Select Contact Group
            </label>
            <Select {...form.register("groupId")} className="text-xs">
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </div>
        )}

        <div className="space-y-1">
          <label className="text-xs font-medium text-foreground">
            Message Type
          </label>
          <Select {...form.register("messageType")} className="text-xs">
            <option value="Template">Approved Template</option>
            <option value="Session Reply">Session Reply (24h window)</option>
          </Select>
        </div>

        {messageType === "Template" ? (
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              Approved Template
            </label>
            <Select {...form.register("templateId")} className="text-xs">
              {approvedTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
      </div>

      {messageType === "Template" && selectedTemplate ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
            <p className="text-xs font-semibold text-foreground">
              Variable Mapping
            </p>
            {selectedTemplate.variables.map((v) => (
              <div key={v} className="flex items-center gap-2">
                <span className="w-10 font-mono text-xs text-muted-foreground">
                  {`{{${v}}}`}
                </span>
                <Input
                  value={variableMappings[v] ?? ""}
                  onChange={(e) =>
                    setVariableMappings((prev) => ({
                      ...prev,
                      [v]: e.target.value,
                    }))
                  }
                  className="h-7 text-xs"
                />
              </div>
            ))}
          </div>
          <TemplatePreview
            headerType={selectedTemplate.headerType}
            headerText={selectedTemplate.headerText}
            body={selectedTemplate.body}
            footer={selectedTemplate.footer}
            sampleValues={resolvedSamples}
            buttons={selectedTemplate.buttons}
          />
        </div>
      ) : (
        <div className="space-y-1">
          <label className="text-xs font-medium text-foreground">
            Message Body
          </label>
          <Textarea
            rows={3}
            placeholder="Write session message..."
            {...form.register("customBody")}
          />
          {form.formState.errors.customBody ? (
            <p className="text-[11px] text-danger">
              {form.formState.errors.customBody.message}
            </p>
          ) : null}
        </div>
      )}

      {/* Scheduling options */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setSaveAsDraftMode(true);
            form.setValue("scheduleMode", "later");
          }}
          className={cn(
            "rounded-lg border p-2.5 text-left text-xs cursor-pointer",
            saveAsDraftMode
              ? "border-primary bg-primary-light/50"
              : "border-border"
          )}
        >
          <p className="font-semibold text-foreground">Save as Draft</p>
          <p className="text-[11px] text-muted-foreground">
            Save configuration without enqueueing live dispatch.
          </p>
        </button>
        <button
          type="button"
          disabled={Boolean(readiness && !readiness.canScheduleLive)}
          onClick={() => {
            setSaveAsDraftMode(false);
            form.setValue("scheduleMode", "later");
          }}
          className={cn(
            "rounded-lg border p-2.5 text-left text-xs",
            readiness && !readiness.canScheduleLive
              ? "cursor-not-allowed border-border opacity-55"
              : "cursor-pointer",
            !saveAsDraftMode
              ? "border-primary bg-primary-light/50"
              : "border-border"
          )}
        >
          <p className="font-semibold text-foreground">Schedule Delivery</p>
          <p className="text-[11px] text-muted-foreground">
            Queue timezone-aware BullMQ WhatsApp delivery.
          </p>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <label className="text-xs font-medium text-foreground">Date</label>
          <Input type="date" {...form.register("scheduledDate")} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-foreground">Time</label>
          <Input type="time" {...form.register("scheduledTime")} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-foreground">Timezone</label>
          <Select {...form.register("timezone")} className="text-xs">
            {SCHEDULED_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-foreground">
          Internal Notes
        </label>
        <Input
          placeholder="Optional team note..."
          {...form.register("internalNotes")}
        />
      </div>

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size="sm">
          {saveAsDraftMode
            ? editingMessage
              ? "Save Draft"
              : "Save as Draft"
            : editingMessage
              ? "Update Schedule"
              : "Schedule Message"}
        </Button>
      </div>
    </form>
  );
}
