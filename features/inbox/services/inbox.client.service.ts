import { CURRENT_AGENT } from "@/config/crm-demo-data";
import type { Contact, Conversation, ConversationFilter } from "@/types/crm";

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export interface ServiceWindowStatus {
  isOpen: boolean;
  hoursRemaining: number;
  label: string;
}

export function getServiceWindowStatus(
  lastCustomerMessageAt: string,
  referenceNowIso?: string
): ServiceWindowStatus {
  const lastMs = Date.parse(lastCustomerMessageAt);
  const nowMs = referenceNowIso ? Date.parse(referenceNowIso) : Date.now();

  if (Number.isNaN(lastMs) || Number.isNaN(nowMs) || lastMs <= 0) {
    return {
      isOpen: false,
      hoursRemaining: 0,
      label: "Service window closed — approved template required",
    };
  }

  const elapsed = nowMs - lastMs;
  const remainingMs = TWENTY_FOUR_HOURS_MS - elapsed;

  if (remainingMs <= 0) {
    return {
      isOpen: false,
      hoursRemaining: 0,
      label: "24h window expired — approved template required",
    };
  }

  const hoursRemaining = Math.max(1, Math.ceil(remainingMs / (60 * 60 * 1000)));
  return {
    isOpen: true,
    hoursRemaining,
    label: `${hoursRemaining}h left in 24h customer service window`,
  };
}

export function filterConversations(
  conversations: readonly Conversation[],
  contactsMap: Map<string, Contact>,
  filter: ConversationFilter,
  searchQuery: string,
  assigneeFilter: string,
  currentUserName?: string
): Conversation[] {
  const q = searchQuery.trim().toLowerCase();
  const me = currentUserName ?? CURRENT_AGENT;

  return conversations.filter((conv) => {
    if (conv.status === "archived") return false;

    if (filter === "closed") {
      if (conv.status !== "closed") return false;
    } else if (conv.status === "closed") {
      return false;
    }

    if (filter === "unread" && conv.unreadCount === 0) return false;
    if (filter === "assigned_to_me" && conv.assignedTo !== me) return false;
    if (filter === "unassigned" && conv.assignedTo !== null) return false;

    if (assigneeFilter !== "all") {
      if (assigneeFilter === "unassigned" && conv.assignedTo !== null) return false;
      if (assigneeFilter !== "unassigned" && conv.assignedTo !== assigneeFilter) {
        return false;
      }
    }

    if (!q) return true;
    const contact = contactsMap.get(conv.contactId);
    const nameMatch = contact?.name.toLowerCase().includes(q) ?? false;
    const phoneMatch = contact?.phone.toLowerCase().includes(q) ?? false;
    const previewMatch = conv.lastMessagePreview.toLowerCase().includes(q);
    return nameMatch || phoneMatch || previewMatch;
  });
}

