"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { getGroupsAction } from "../actions/get-groups.action";
import type {
  GetGroupsParams,
  PaginatedGroupsResult,
} from "../types/group.types";

export function useGroupsQuery(
  initialData: PaginatedGroupsResult,
  params: GetGroupsParams
) {
  const [data, setData] = useState<PaginatedGroupsResult>(initialData);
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
      const parsedParams = JSON.parse(serializedParams) as GetGroupsParams;
      const res = await getGroupsAction(parsedParams);
      if (id !== requestIdRef.current) return;
      if (!res.success || !res.data) {
        setError(res.error ?? "Failed to load contact groups.");
        return;
      }
      setData(res.data);
    } catch {
      if (id === requestIdRef.current) {
        setError("Network error while loading contact groups.");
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

