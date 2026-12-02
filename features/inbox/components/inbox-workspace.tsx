"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SideDrawer } from "@/components/shared/side-drawer";
import { addInternalNoteAction } from "@/features/conversations/actions/add-internal-note.action";
import { getWhatsAppAccountsAction } from "@/features/whatsapp-accounts/actions/get-whatsapp-accounts.action";
import { retryMessageAction } from "@/features/whatsapp-messaging/actions/retry-message.action";
import { sendMediaMessageAction } from "@/features/whatsapp-messaging/actions/send-media-message.action";
import { sendTemplateMessageAction } from "@/features/whatsapp-messaging/actions/send-template-message.action";
import { sendTextMessageAction } from "@/features/whatsapp-messaging/actions/send-text-message.action";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { useToast } from "@/providers/toast-provider";
import type { ConversationFilter, InboxMessage, MessageDeliveryStatus } from "@/types/crm";
import { filterConversations } from "../services/inbox.client.service";
import { ChatWindowPanel, type OutboundComposerPayload } from "./chat-window-panel";
import { ConversationListPanel } from "./conversation-list-panel";
import { CustomerInfoPanel } from "./customer-info-panel";

function mapServerStatus(status: string): MessageDeliveryStatus {
  const lower = status.toLowerCase();
  if (
    lower === "queued" ||
    lower === "processing" ||
    lower === "sent" ||
    lower === "delivered" ||
    lower === "read" ||
    lower === "failed"
  ) {
    return lower;
  }
  return "queued";
}

export function InboxWorkspace() {
  const searchParams = useSearchParams();
  const initialConvParam = searchParams.get("conversationId");
  const { contacts, conversations, templates, teamMembers, whatsappAccounts } =
    useCrmState();
  const { toast } = useToast();

  const [filter, setFilter] = useState<ConversationFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialConvParam ?? conversations[0]?.id ?? null
  );
  const [mobileShowChat, setMobileShowChat] = useState(Boolean(initialConvParam));
  const [mobileCustomerOpen, setMobileCustomerOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [retryingMessageId, setRetryingMessageId] = useState<string | null>(null);
  const [envConfiguredOverride, setEnvConfiguredOverride] = useState<boolean | null>(
    null
  );

  // Lazy-refresh env/account readiness on first interaction without calling setState in useEffect
  async function syncMetaStatusOnce() {
    if (envConfiguredOverride !== null) return;
    try {
      const res = await getWhatsAppAccountsAction();
      if (res.success && res.data) {
        setEnvConfiguredOverride(res.data.environment.isConfigured);
      }
    } catch {
      // Non-blocking
    }
  }

  const currentUserMember = useMemo(
    () => teamMembers.find((m) => m.isCurrentUser),
    [teamMembers]
  );

  const metaStatus = useMemo(() => {
    const connected = whatsappAccounts.find(
      (a) => a.connectionStatus === "Connected"
    );
    const attention = whatsappAccounts.find(
      (a) => a.connectionStatus === "Requires Attention"
    );
    if (connected && envConfiguredOverride !== false) {
      return {
        label: "Cloud API Connected",
        tone: "success" as const,
        dotClass: "bg-success",
        subtitle: `Connected via ${connected.phoneNumber} · Live Meta Cloud API dispatch`,
      };
    }
    if (attention) {
      return {
        label: "Attention Required",
        tone: "danger" as const,
        dotClass: "bg-danger",
        subtitle: "WhatsApp account verification or token refresh required.",
      };
    }
    return {
      label: "Meta API Not Configured",
      tone: "warning" as const,
      dotClass: "bg-warning",
      subtitle:
        "Configure Meta Cloud API credentials or connect an account to send live messages.",
    };
  }, [whatsappAccounts, envConfiguredOverride]);

  const contactsMap = useMemo(
    () => new Map(contacts.map((c) => [c.id, c])),
    [contacts]
  );

  const filteredConversations = useMemo(() => {
    const base = filterConversations(
      conversations,
      contactsMap,
      filter,
      searchQuery,
      assigneeFilter,
      currentUserMember?.name
    );
    if (dateFilter === "today") {
      return base.filter(
        (c) =>
          c.lastMessageTimeLabel.includes("AM") ||
          c.lastMessageTimeLabel.includes("PM")
      );
    }
    return base;
  }, [
    conversations,
    contactsMap,
    filter,
    searchQuery,
    assigneeFilter,
    dateFilter,
    currentUserMember,
  ]);

  const activeConversation = useMemo(() => {
    return (
      conversations.find((c) => c.id === selectedId) ??
      filteredConversations[0] ??
      null
    );
  }, [conversations, selectedId, filteredConversations]);

  const activeContact = activeConversation
    ? contactsMap.get(activeConversation.contactId) ?? null
    : null;

  function handleSelectConversation(id: string) {
    setSelectedId(id);
    setMobileShowChat(true);
    crmActions.markConversationRead(id);
    void syncMetaStatusOnce();
  }

  async function handleSendMessage(payload: OutboundComposerPayload) {
    if (!activeConversation) return;
    setIsSending(true);
    void syncMetaStatusOnce();

    const conversationId = activeConversation.id;
    const tempId = `msg-temp-${Date.now()}`;
    const nowTime = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date());

    const optimistic: InboxMessage = {
      id: tempId,
      conversationId,
      direction: "outbound",
      messageType: payload.templateId
        ? "template"
        : payload.attachment
          ? payload.attachment.type
          : "text",
      senderName: currentUserMember?.name ?? "Workspace Agent",
      text:
        payload.text.trim() ||
        (payload.attachment
          ? `[${payload.attachment.type.toUpperCase()}] ${payload.attachment.fileName}`
          : ""),
      timestamp: nowTime,
      dateLabel: "Today",
      status: "queued",
      attachment: payload.attachment
        ? {
            type: payload.attachment.type,
            fileName: payload.attachment.fileName,
            fileSize: payload.attachment.fileSize,
            caption: payload.attachment.caption,
            mediaUrl: payload.attachment.mediaUrl,
          }
        : undefined,
      templateName: payload.templateName,
      replyTo: payload.replyTo,
    };

    crmActions.appendConversationMessage(conversationId, optimistic);

    try {
      const res = payload.templateId
        ? await sendTemplateMessageAction({
            conversationId,
            templateId: payload.templateId,
            renderedText: payload.text,
            replyToMessageId: payload.replyTo?.id,
          })
        : payload.attachment
          ? await sendMediaMessageAction({
              conversationId,
              mediaType: payload.attachment.type.toUpperCase() as
                | "IMAGE"
                | "VIDEO"
                | "AUDIO"
                | "DOCUMENT",
              fileName: payload.attachment.fileName,
              mimeType: payload.attachment.mimeType ?? "application/octet-stream",
              fileSize: payload.attachment.fileSizeBytes ?? 1024,
              mediaUrl: payload.attachment.mediaUrl,
              caption: payload.attachment.caption ?? (payload.text || undefined),
              replyToMessageId: payload.replyTo?.id,
            })
          : await sendTextMessageAction({
              conversationId,
              text: payload.text,
              replyToMessageId: payload.replyTo?.id,
            });

      if (!res.success || !res.data) {
        const errMsg = res.error ?? "Unable to send WhatsApp message.";
        crmActions.updateConversationMessage(conversationId, tempId, {
          status: "failed",
          errorMessage: errMsg,
        });
        toast({
          title: "Message blocked",
          description: errMsg,
          tone: "danger",
        });
        return;
      }

      const dispatch = res.data;
      const mappedStatus = mapServerStatus(dispatch.status);

      crmActions.updateConversationMessage(conversationId, tempId, {
        id: dispatch.id,
        status: mappedStatus,
        metaMessageId: dispatch.metaMessageId,
        errorCode: dispatch.errorCode,
        errorMessage: dispatch.errorMessage,
      });

      if (mappedStatus === "failed") {
        toast({
          title: "Meta delivery failed",
          description:
            dispatch.errorMessage ?? "WhatsApp Cloud API returned an error.",
          tone: "danger",
        });
      } else if (mappedStatus === "queued") {
        toast({
          title: "Queued for worker delivery",
          description:
            dispatch.queueStatusMessage ??
            "Message queued in BullMQ for WhatsApp delivery.",
          tone: "info",
        });
      } else {
        toast({
          title: "Sent to Meta Cloud API",
          description: dispatch.metaMessageId
            ? `Message ID: ${dispatch.metaMessageId}`
            : "Dispatched via WhatsApp Cloud API.",
          tone: "success",
        });
      }
    } catch (error) {
      const errMsg =
        error instanceof Error ? error.message : "Unexpected error sending message.";
      crmActions.updateConversationMessage(conversationId, tempId, {
        status: "failed",
        errorMessage: errMsg,
      });
      toast({
        title: "Failed to dispatch message",
        description: errMsg,
        tone: "danger",
      });
    } finally {
      setIsSending(false);
    }
  }

  async function handleRetryMessage(messageId: string) {
    if (!activeConversation) return;
    const conversationId = activeConversation.id;
    setRetryingMessageId(messageId);
    crmActions.updateConversationMessage(conversationId, messageId, {
      status: "queued",
      errorMessage: null,
    });

    try {
      const res = await retryMessageAction({ messageId });
      if (!res.success || !res.data) {
        const errMsg = res.error ?? "Retry failed.";
        crmActions.updateConversationMessage(conversationId, messageId, {
          status: "failed",
          errorMessage: errMsg,
        });
        toast({ title: "Retry failed", description: errMsg, tone: "danger" });
        return;
      }

      const dispatch = res.data;
      const mapped = mapServerStatus(dispatch.status);
      crmActions.updateConversationMessage(conversationId, messageId, {
        status: mapped,
        metaMessageId: dispatch.metaMessageId,
        errorCode: dispatch.errorCode,
        errorMessage: dispatch.errorMessage,
      });

      toast({
        title:
          mapped === "failed"
            ? "Retry failed"
            : mapped === "queued"
              ? "Re-queued for worker"
              : "Retry sent",
        description: dispatch.errorMessage ?? undefined,
        tone: mapped === "failed" ? "danger" : "success",
      });
    } finally {
      setRetryingMessageId(null);
    }
  }

  async function handleAddNote(content: string) {
    if (!activeConversation || !activeContact) return;
    const res = await addInternalNoteAction({
      conversationId: activeConversation.id,
      content,
    });
    if (res.success && res.data) {
      crmActions.appendConversationInternalNote(activeConversation.id, res.data);
      toast({ title: "Internal note saved", tone: "success" });
    } else {
      crmActions.addContactNote(activeContact.id, content);
      toast({
        title: res.error ? "Saved locally" : "Internal note saved",
        description: res.error ?? undefined,
        tone: res.error ? "warning" : "success",
      });
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-foreground">
            WhatsApp Inbox
          </h1>
          <p className="text-xs text-muted-foreground">{metaStatus.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {metaStatus.tone !== "success" ? (
            <Link
              href="/dashboard/channels/whatsapp"
              className="text-xs font-medium text-primary hover:underline"
            >
              Configure Meta API
            </Link>
          ) : null}
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
            <span className={cn("h-1.5 w-1.5 rounded-full", metaStatus.dotClass)} />
            {metaStatus.label}
          </span>
        </div>
      </div>

      {/* Three-column workspace container */}
      <div className="grid h-[calc(100vh-11.5rem)] min-h-[580px] grid-cols-1 overflow-hidden rounded-[10px] border border-border bg-card lg:grid-cols-[310px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_310px]">
        {/* Left column */}
        <div
          className={cn(
            "h-full overflow-hidden",
            mobileShowChat ? "hidden lg:block" : "block"
          )}
        >
          <ConversationListPanel
            conversations={filteredConversations}
            contactsMap={contactsMap}
            teamMembers={teamMembers}
            selectedId={activeConversation?.id ?? null}
            onSelect={handleSelectConversation}
            filter={filter}
            onFilterChange={setFilter}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            assigneeFilter={assigneeFilter}
            onAssigneeFilterChange={setAssigneeFilter}
            dateFilter={dateFilter}
            onDateFilterChange={setDateFilter}
          />
        </div>

        {/* Center column */}
        <div
          className={cn(
            "h-full min-w-0 overflow-hidden",
            mobileShowChat ? "block" : "hidden lg:block"
          )}
        >
          <ChatWindowPanel
            conversation={activeConversation}
            contact={activeContact}
            templates={templates}
            metaStatusLabel={metaStatus.label}
            metaStatusTone={metaStatus.tone}
            isSending={isSending}
            retryingMessageId={retryingMessageId}
            onBackToList={() => setMobileShowChat(false)}
            onOpenCustomerDrawer={() => setMobileCustomerOpen(true)}
            onSendMessage={handleSendMessage}
            onRetryMessage={handleRetryMessage}
            onMarkUnread={() => {
              if (!activeConversation) return;
              crmActions.markConversationUnread(activeConversation.id);
              toast({ title: "Marked as unread", tone: "info" });
            }}
            onArchive={() => {
              if (!activeConversation) return;
              crmActions.setConversationStatus(activeConversation.id, "archived");
              toast({ title: "Conversation archived", tone: "info" });
            }}
            onToggleClosed={() => {
              if (!activeConversation) return;
              const nextStatus =
                activeConversation.status === "closed" ? "open" : "closed";
              crmActions.setConversationStatus(activeConversation.id, nextStatus);
              toast({
                title:
                  nextStatus === "closed"
                    ? "Conversation closed"
                    : "Conversation reopened",
                tone: "success",
              });
            }}
          />
        </div>

        {/* Right column (desktop xl+) */}
        <div className="hidden h-full overflow-hidden xl:block">
          <CustomerInfoPanel
            contact={activeContact}
            conversation={activeConversation}
            teamMembers={teamMembers}
            onAssignAgent={(agent, userId) => {
              if (!activeConversation) return;
              crmActions.assignConversation(activeConversation.id, agent, userId);
              toast({
                title: agent ? `Assigned to ${agent}` : "Conversation unassigned",
                tone: "success",
              });
            }}
            onAddTag={(tag) => {
              if (!activeContact) return;
              crmActions.bulkAssignTag([activeContact.id], tag);
              toast({ title: `Label "${tag}" added`, tone: "success" });
            }}
            onRemoveTag={(tag) => {
              if (!activeContact) return;
              crmActions.updateContact(activeContact.id, {
                tags: activeContact.tags.filter((t) => t !== tag),
              });
            }}
            onAddNote={handleAddNote}
          />
        </div>
      </div>

      {/* Mobile / tablet Customer Info drawer */}
      <SideDrawer
        open={mobileCustomerOpen}
        onOpenChange={setMobileCustomerOpen}
        title={activeContact?.name ?? "Customer Info"}
        subtitle={activeContact?.company ?? "Contact details"}
        widthClass="w-full max-w-sm"
      >
        <div className="-mx-5 -my-4">
          <CustomerInfoPanel
            contact={activeContact}
            conversation={activeConversation}
            teamMembers={teamMembers}
            onAssignAgent={(agent, userId) => {
              if (!activeConversation) return;
              crmActions.assignConversation(
                activeConversation.id,
                agent,
                userId
              );
            }}
            onAddTag={(tag) => {
              if (!activeContact) return;
              crmActions.bulkAssignTag([activeContact.id], tag);
            }}
            onRemoveTag={(tag) => {
              if (!activeContact) return;
              crmActions.updateContact(activeContact.id, {
                tags: activeContact.tags.filter((t) => t !== tag),
              });
            }}
            onAddNote={handleAddNote}
          />
        </div>
      </SideDrawer>
    </div>
  );
}
