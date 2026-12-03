"use client";

import { useCallback, useEffect, useState } from "react";

import { exportReportAction } from "../actions/export-report.action";
import { getCampaignAnalyticsAction } from "../actions/get-campaign-analytics.action";
import { getDashboardAnalyticsAction } from "../actions/get-dashboard-analytics.action";
import { getMessageAnalyticsAction } from "../actions/get-message-analytics.action";
import { getReportDataAction } from "../actions/get-report-data.action";
import { getTeamPerformanceAction } from "../actions/get-team-performance.action";
import type {
  ExportFormatCode,
  ReportTypeCode,
} from "../constants/analytics.constants";
import type {
  CampaignAnalyticsReportDTO,
  DashboardAnalyticsDTO,
  MessageAnalyticsDTO,
  PaginatedReportDataDTO,
  TeamPerformanceReportDTO,
} from "../types/analytics.types";
import { triggerAnalyticsDownload } from "../services/analytics.service";
import type { AnalyticsRangeSelection } from "@/types/modules";

export function useDashboardAnalytics(range: AnalyticsRangeSelection) {
  const [data, setData] = useState<DashboardAnalyticsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => {
    setNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    getDashboardAnalyticsAction({
      preset: range.preset,
      custom: range.custom,
    })
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setData(res.data);
          setError(null);
        } else {
          setError(res.error ?? "Unable to load analytics dashboard.");
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load analytics.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range.preset, range.custom, nonce]);

  const exportReport = useCallback(
    async (
      reportType: ReportTypeCode,
      format: ExportFormatCode = "csv",
      options?: { search?: string; campaignId?: string }
    ) => {
      const res = await exportReportAction({
        reportType,
        format,
        preset: range.preset,
        custom: range.custom,
        search: options?.search ?? "",
        campaignId: options?.campaignId,
      });
      if (res.success && res.data) {
        triggerAnalyticsDownload(
          res.data.fileName,
          res.data.mimeType,
          res.data.content
        );
      }
      return res;
    },
    [range.preset, range.custom]
  );

  return { data, loading, error, refresh, exportReport };
}

export function useMessageAnalytics(range: AnalyticsRangeSelection) {
  const [data, setData] = useState<MessageAnalyticsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    getMessageAnalyticsAction({
      preset: range.preset,
      custom: range.custom,
    })
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setData(res.data);
          setError(null);
        } else {
          setError(res.error ?? "Unable to load message analytics.");
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load message reports."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range.preset, range.custom, nonce]);

  return { data, loading, error, refresh };
}

export function useCampaignAnalyticsReport(params: {
  range: AnalyticsRangeSelection;
  campaignId?: string;
  recipientPage: number;
  recipientPageSize?: number;
}) {
  const [data, setData] = useState<CampaignAnalyticsReportDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    getCampaignAnalyticsAction({
      preset: params.range.preset,
      custom: params.range.custom,
      campaignId: params.campaignId,
      recipientPage: params.recipientPage,
      recipientPageSize: params.recipientPageSize ?? 20,
    })
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setData(res.data);
          setError(null);
        } else {
          setError(res.error ?? "Unable to load campaign reports.");
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load campaign reports."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    params.range.preset,
    params.range.custom,
    params.campaignId,
    params.recipientPage,
    params.recipientPageSize,
    nonce,
  ]);

  return { data, loading, error, refresh };
}

export function useTeamPerformanceAnalytics(range: AnalyticsRangeSelection) {
  const [data, setData] = useState<TeamPerformanceReportDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    getTeamPerformanceAction({
      preset: range.preset,
      custom: range.custom,
    })
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setData(res.data);
          setError(null);
        } else {
          setError(res.error ?? "Unable to load team performance report.");
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load team performance."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range.preset, range.custom, nonce]);

  return { data, loading, error, refresh };
}

export function useReportExplorer(params: {
  reportType: ReportTypeCode;
  range: AnalyticsRangeSelection;
  search: string;
  sortBy: string;
  sortOrder: "asc" | "desc";
  page: number;
  pageSize?: number;
  campaignId?: string;
}) {
  const [data, setData] = useState<PaginatedReportDataDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getReportDataAction({
      reportType: params.reportType,
      preset: params.range.preset,
      custom: params.range.custom,
      search: params.search,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      page: params.page,
      pageSize: params.pageSize ?? 15,
      campaignId: params.campaignId,
    })
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setData(res.data);
          setError(null);
        } else {
          setError(res.error ?? "Unable to load report data.");
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load report.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    params.reportType,
    params.range.preset,
    params.range.custom,
    params.search,
    params.sortBy,
    params.sortOrder,
    params.page,
    params.pageSize,
    params.campaignId,
  ]);

  return { data, loading, error };
}
