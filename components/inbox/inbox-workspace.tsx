"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChatWindowPanel } from "@/components/inbox/chat-window-panel";
import { ConversationListPanel } from "@/components/inbox/conversation-list-panel";
import { CustomerInfoPanel } from "@/components/inbox/customer-info-panel";
import { SideDrawer } from "@/components/shared/side-drawer";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import { filterConversations } from "@/services/inbox.service";
import { cn } from "@/lib/utils";
import type { ConversationFilter } from "@/types/crm";

export function InboxWorkspace() {
  const searchParams = useSearchParams();
  const initialConvParam = searchParams.get("conversationId");
  const { contacts, conversations } = useCrmState();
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
      assigneeFilter
    );
    if (dateFilter === "today") {
      return base.filter((c) => c.lastMessageTimeLabel.includes("AM") || c.lastMessageTimeLabel.includes("PM"));
    }
    return base;
  }, [conversations, contactsMap, filter, searchQuery, assigneeFilter, dateFilter]);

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
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-foreground">
            WhatsApp Inbox
          </h1>
          <p className="text-xs text-muted-foreground">
            Demo team inbox · Messages are simulated locally and not dispatched via Meta API.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-warning" />
          Demo Mode Active
        </span>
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
            onBackToList={() => setMobileShowChat(false)}
            onOpenCustomerDrawer={() => setMobileCustomerOpen(true)}
            onSendMessage={(params) => {
              if (!activeConversation) return;
              crmActions.sendDemoMessage({
                conversationId: activeConversation.id,
                ...params,
              });
              toast({
                title: "Demo message sent",
                description: params.templateName
                  ? `Simulated template "${params.templateName}" locally.`
                  : "Message added to demo conversation history.",
                tone: "success",
              });
            }}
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
            onAssignAgent={(agent) => {
              if (!activeConversation) return;
              crmActions.assignConversation(activeConversation.id, agent);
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
            onAddNote={(content) => {
              if (!activeContact) return;
              crmActions.addContactNote(activeContact.id, content);
              toast({ title: "Internal note saved", tone: "success" });
            }}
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
            onAssignAgent={(agent) => {
              if (!activeConversation) return;
              crmActions.assignConversation(activeConversation.id, agent);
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
            onAddNote={(content) => {
              if (!activeContact) return;
              crmActions.addContactNote(activeContact.id, content);
            }}
          />
        </div>
      </SideDrawer>
    </div>
  );
}

