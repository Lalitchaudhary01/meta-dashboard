"use client";

import { useCallback, useEffect, useState } from "react";

import { cancelScheduledMessageAction } from "../actions/cancel-scheduled-message.action";
import { createScheduledMessageAction } from "../actions/create-scheduled-message.action";
import { duplicateScheduledMessageAction } from "../actions/duplicate-scheduled-message.action";
import { getScheduledMessageByIdAction } from "../actions/get-scheduled-message-by-id.action";
import { getScheduledMessagesAction } from "../actions/get-scheduled-messages.action";
import { retryScheduledMessageAction } from "../actions/retry-scheduled-message.action";
import { updateScheduledMessageAction } from "../actions/update-scheduled-message.action";
import type {
  CreateScheduledMessageInput,
  GetScheduledMessagesQueryInput,
  UpdateScheduledMessageInput,
} from "../schemas/scheduled.schema";
import type {
  PaginatedScheduledMessagesResult,
  ScheduledMessageDTO,
  ScheduledReadiness,
} from "../types/scheduled.types";

const DEFAULT_READINESS: ScheduledReadiness = {
  metaConfigured: false,
  redisConfigured: false,
  canScheduleLive: false,
  reason: null,
};

export function useScheduledMessages(
  initialQuery?: Partial<GetScheduledMessagesQueryInput>
) {
  const [query, setQuery] = useState<GetScheduledMessagesQueryInput>({
    search: initialQuery?.search ?? "",
    status: initialQuery?.status ?? "ALL",
    messageType: initialQuery?.messageType ?? "ALL",
    page: initialQuery?.page ?? 1,
    pageSize: initialQuery?.pageSize ?? 10,
  });

  const [data, setData] = useState<PaginatedScheduledMessagesResult>({
    items: [],
    uiItems: [],
    page: 1,
    pageSize: 10,
    totalCount: 0,
    totalPages: 1,
    kpis: {
      total: 0,
      scheduled: 0,
      sentOrDelivered: 0,
      failed: 0,
      cancelled: 0,
    },
    readiness: DEFAULT_READINESS,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const refresh = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    getScheduledMessagesAction(query)
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setData(res.data);
          setError(null);
        } else {
          setError(res.error ?? "Failed to load scheduled messages");
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load scheduled messages");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, reloadNonce]);

  const createScheduled = useCallback(
    async (input: CreateScheduledMessageInput) => {
      const res = await createScheduledMessageAction(input);
      if (res.success) {
        refresh();
      }
      return res;
    },
    [refresh]
  );

  const updateScheduled = useCallback(
    async (input: UpdateScheduledMessageInput) => {
      const res = await updateScheduledMessageAction(input);
      if (res.success) {
        refresh();
      }
      return res;
    },
    [refresh]
  );

  const cancelScheduled = useCallback(
    async (id: string) => {
      const res = await cancelScheduledMessageAction({ id });
      if (res.success) {
        refresh();
      }
      return res;
    },
    [refresh]
  );

  const duplicateScheduled = useCallback(
    async (id: string) => {
      const res = await duplicateScheduledMessageAction({ id });
      if (res.success) {
        refresh();
      }
      return res;
    },
    [refresh]
  );

  const retryScheduled = useCallback(
    async (id: string) => {
      const res = await retryScheduledMessageAction({ id });
      if (res.success) {
        refresh();
      }
      return res;
    },
    [refresh]
  );

  const getScheduledById = useCallback(
    async (id: string): Promise<ScheduledMessageDTO | null> => {
      const res = await getScheduledMessageByIdAction({ id });
      return res.success && res.data ? res.data.item : null;
    },
    []
  );

  return {
    items: data.items,
    uiItems: data.uiItems,
    page: data.page,
    pageSize: data.pageSize,
    totalCount: data.totalCount,
    totalPages: data.totalPages,
    kpis: data.kpis,
    readiness: data.readiness,
    query,
    setQuery,
    loading,
    error,
    refresh,
    createScheduled,
    updateScheduled,
    cancelScheduled,
    duplicateScheduled,
    retryScheduled,
    getScheduledById,
  };
}
