"use client";

import { AlertCircle, CheckCheck } from "lucide-react";
import { ContactAvatar } from "@/components/shared/contact-avatar";
import { FilterDropdown } from "@/components/shared/filter-dropdown";
import { SearchInput } from "@/components/shared/search-input";
import { formatFullPhone } from "@/features/contacts";
import { cn } from "@/lib/utils";
import type { TeamMember } from "@/types/admin";
import type {
  Contact,
  Conversation,
  ConversationFilter,
} from "@/types/crm";

const FILTER_TABS: ReadonlyArray<{ id: ConversationFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "assigned_to_me", label: "Mine" },
  { id: "unassigned", label: "Unassigned" },
  { id: "closed", label: "Closed" },
];

interface ConversationListPanelProps {
  conversations: readonly Conversation[];
  contactsMap: Map<string, Contact>;
  teamMembers?: readonly TeamMember[];
  selectedId: string | null;
  onSelect: (conversationId: string) => void;
  filter: ConversationFilter;
  onFilterChange: (filter: ConversationFilter) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  assigneeFilter: string;
  onAssigneeFilterChange: (value: string) => void;
  dateFilter: string;
  onDateFilterChange: (value: string) => void;
}

export function ConversationListPanel({
  conversations,
  contactsMap,
  teamMembers = [],
  selectedId,
  onSelect,
  filter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  assigneeFilter,
  onAssigneeFilterChange,
  dateFilter,
  onDateFilterChange,
}: ConversationListPanelProps) {
  const activeAgentNames = teamMembers
    .filter((m) => m.status === "Active")
    .map((m) => m.name);

  const assigneeOptions = [
    { value: "all", label: "All agents" },
    { value: "unassigned", label: "Unassigned" },
    ...activeAgentNames.map((agent) => ({ value: agent, label: agent })),
  ];

  const dateOptions = [
    { value: "all", label: "Any time" },
    { value: "today", label: "Today" },
    { value: "7d", label: "Last 7 days" },
  ];

  return (
    <section
      aria-label="Conversations list"
      className="flex h-full flex-col border-r border-border bg-card"
    >
      <div className="space-y-2.5 border-b border-border p-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[13.5px] font-semibold text-foreground">
            Conversations
          </h2>
          <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
            {conversations.length}
          </span>
        </div>

        <SearchInput
          value={searchQuery}
          onChange={onSearchChange}
          placeholder="Search name, phone, or message..."
          ariaLabel="Search conversations"
        />

        <div
          role="tablist"
          aria-label="Conversation filters"
          className="flex flex-wrap gap-1"
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onFilterChange(tab.id)}
                className={cn(
                  "rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <FilterDropdown
            label="Agent"
            value={assigneeFilter}
            onChange={onAssigneeFilterChange}
            options={assigneeOptions}
            className="h-7 px-2 text-[11px]"
          />
          <FilterDropdown
            label="Date"
            value={dateFilter}
            onChange={onDateFilterChange}
            options={dateOptions}
            className="h-7 px-2 text-[11px]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-border">
        {conversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <CheckCheck className="mb-2 h-5 w-5 text-tertiary" />
            <p className="text-xs font-medium text-foreground">
              No matching conversations
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Adjust your search or status filter to view threads.
            </p>
          </div>
        ) : (
          conversations.map((conv) => {
            const contact = contactsMap.get(conv.contactId);
            const name = contact?.name ?? "Unknown Contact";
            const isSelected = conv.id === selectedId;

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelect(conv.id)}
                className={cn(
                  "flex w-full items-start gap-3 px-3.5 py-3 text-left transition-colors cursor-pointer",
                  isSelected
                    ? "bg-sidebar-accent/70"
                    : "hover:bg-accent/60"
                )}
              >
                <ContactAvatar
                  name={name}
                  size="md"
                  online={conv.isOnline}
                />

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-[13px] font-medium text-foreground">
                        {name}
                      </span>
                      {conv.priority === "high" ? (
                        <AlertCircle
                          aria-label="High priority"
                          className="h-3 w-3 shrink-0 text-warning"
                        />
                      ) : null}
                    </div>
                    <span className="shrink-0 text-[10.5px] text-tertiary tabular-nums">
                      {conv.lastMessageTimeLabel}
                    </span>
                  </div>

                  <p className="truncate text-[11.5px] text-muted-foreground">
                    {conv.lastMessagePreview}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="truncate text-[10.5px] text-tertiary">
                      {conv.assignedTo
                        ? conv.assignedTo
                        : contact
                          ? formatFullPhone(contact.countryCode, contact.phone)
                          : "Unassigned"}
                    </span>
                    {conv.unreadCount > 0 ? (
                      <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground tabular-nums">
                        {conv.unreadCount}
                      </span>
                    ) : null}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}

