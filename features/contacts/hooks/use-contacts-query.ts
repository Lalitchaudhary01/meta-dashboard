"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { getContactsAction } from "../actions/get-contacts.action";
import type {
  GetContactsParams,
  PaginatedContactsResult,
} from "../types/contact.types";

export function useContactsQuery(
  initialData: PaginatedContactsResult,
  params: GetContactsParams
) {
  const [data, setData] = useState<PaginatedContactsResult>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const hasMountedRef = useRef(false);

  const serializedParams = JSON.stringify(params);

  const refetch = useCallback(async () => {
    const id = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const parsedParams = JSON.parse(serializedParams) as GetContactsParams;
      const res = await getContactsAction(parsedParams);
      if (id !== requestIdRef.current) return;
      if (!res.success || !res.data) {
        setError(res.error ?? "Failed to load contacts.");
        return;
      }
      setData(res.data);
    } catch {
      if (id === requestIdRef.current) {
        setError("Network error while loading contacts.");
      }
    } finally {
      if (id === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [serializedParams]);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      setData(initialData);
      return;
    }
    void refetch();
  }, [refetch, initialData]);

  return {
    data,
    loading,
    error,
    refetch,
  };
}

