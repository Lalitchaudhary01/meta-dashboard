import type {
  ConversationInternalNote,
  ConversationLabelTag,
  ConversationPriority,
  ConversationStatus,
  InboxMessage,
} from "@/types/crm";

export interface ConversationFilterParams {
  status?: "ALL" | "OPEN" | "CLOSED" | "ARCHIVED";
  assignment?: "ALL" | "MINE" | "UNASSIGNED" | string;
  search?: string;
  whatsappAccountId?: string;
  limit?: number;
  cursor?: string;
}

export interface ConversationContactSummary {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  countryCode: string;
  status: string;
}

export interface ConversationDetailDTO {
  id: string;
  organizationId: string;
  contactId: string;
  whatsappAccountId: string | null;
  whatsappPhoneDisplay: string | null;
  assignedToId: string | null;
  assignedToName: string | null;
  status: ConversationStatus;
  priority: ConversationPriority;
  unreadCount: number;
  lastIncomingMessageAt: string | null;
  serviceWindowExpiresAt: string | null;
  isServiceWindowOpen: boolean;
  lastMessagePreview: string;
  lastMessageAt: string | null;
  contact: ConversationContactSummary;
  labels: ConversationLabelTag[];
  internalNotes: ConversationInternalNote[];
  messages: InboxMessage[];
}

export interface PaginatedConversationsResult {
  items: ConversationDetailDTO[];
  nextCursor: string | null;
  totalCount: number;
}
