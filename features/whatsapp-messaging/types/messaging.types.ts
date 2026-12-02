import type { MessageStatus, MessageType } from "@prisma/client";
import type { InboxMessage } from "@/types/crm";

export interface OutboundDispatchResult {
  id: string;
  conversationId: string;
  status: MessageStatus;
  metaMessageId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  dispatchedVia: "redis_queue" | "direct_sync";
  queueStatusMessage?: string;
}

export interface MessageStatusHistoryItem {
  id: string;
  status: MessageStatus;
  rawTimestamp: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface MessageHistoryItem extends InboxMessage {
  type: MessageType;
  statusEvents: MessageStatusHistoryItem[];
}

export interface PaginatedMessageHistoryResult {
  conversationId: string;
  items: MessageHistoryItem[];
  nextCursor: string | null;
  totalCount: number;
}
