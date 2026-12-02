"use client";

import { useCallback, useEffect, useState } from "react";
import { cancelCampaignAction } from "../actions/cancel-campaign.action";
import { deleteCampaignAction } from "../actions/delete-campaign.action";
import { duplicateCampaignAction } from "../actions/duplicate-campaign.action";
import { getCampaignAnalyticsAction } from "../actions/get-campaign-analytics.action";
import { getCampaignByIdAction } from "../actions/get-campaign-by-id.action";
import { getCampaignRecipientsAction } from "../actions/get-campaign-recipients.action";
import { pauseCampaignAction } from "../actions/pause-campaign.action";
import { resumeCampaignAction } from "../actions/resume-campaign.action";
import { startCampaignAction } from "../actions/start-campaign.action";
import { useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import type { Campaign } from "@/types/crm";
import type {
  CampaignAnalyticsDTO,
  CampaignDTO,
  CampaignRecipientDTO,
  CampaignRecipientStatusCode,
  CampaignRuntimeReadiness,
} from "../types/campaign.types";

export function useCampaignDetail(campaignId: string) {
  const { campaigns } = useCrmState();
  const { toast } = useToast();

  const fallbackUi = campaigns.find((c) => c.id === campaignId) ?? null;

  const [campaignDto, setCampaignDto] = useState<CampaignDTO | null>(null);
  const [campaignUi, setCampaignUi] = useState<Campaign | null>(fallbackUi);
  const [readiness, setReadiness] = useState<CampaignRuntimeReadiness>({
    metaConfigured: false,
    redisConfigured: false,
    canDispatch: false,
    reason: null,
  });
  const [analytics, setAnalytics] = useState<CampaignAnalyticsDTO | null>(null);

  const [recipientStatus, setRecipientStatus] = useState<
    "ALL" | CampaignRecipientStatusCode
  >("ALL");
  const [recipientSearch, setRecipientSearch] = useState("");
  const [recipientPage, setRecipientPage] = useState(1);
  const recipientPageSize = 20;

  const [recipients, setRecipients] = useState<CampaignRecipientDTO[]>([]);
  const [recipientsTotal, setRecipientsTotal] = useState(0);
  const [recipientsTotalPages, setRecipientsTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [mutating, setMutating] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [detailRes, recRes, analyticsRes] = await Promise.all([
        getCampaignByIdAction({ campaignId }),
        getCampaignRecipientsAction({
          campaignId,
          status: recipientStatus,
          search: recipientSearch,
          page: recipientPage,
          pageSize: recipientPageSize,
        }),
        getCampaignAnalyticsAction({ campaignId }),
      ]);
      if (detailRes.success && detailRes.data) {
        setCampaignDto(detailRes.data.campaign);
        setCampaignUi(detailRes.data.ui);
        setReadiness(detailRes.data.readiness);
      }
      if (recRes.success && recRes.data) {
        setRecipients(recRes.data.items);
        setRecipientsTotal(recRes.data.totalCount);
        setRecipientsTotalPages(recRes.data.totalPages);
      }
      if (analyticsRes.success && analyticsRes.data) {
        setAnalytics(analyticsRes.data);
      }
    } finally {
      setLoading(false);
    }
  }, [campaignId, recipientStatus, recipientSearch, recipientPage]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      getCampaignByIdAction({ campaignId }),
      getCampaignRecipientsAction({
        campaignId,
        status: recipientStatus,
        search: recipientSearch,
        page: recipientPage,
        pageSize: recipientPageSize,
      }),
      getCampaignAnalyticsAction({ campaignId }),
    ]).then(([detailRes, recRes, analyticsRes]) => {
      if (cancelled) return;
      if (detailRes.success && detailRes.data) {
        setCampaignDto(detailRes.data.campaign);
        setCampaignUi(detailRes.data.ui);
        setReadiness(detailRes.data.readiness);
      }
      if (recRes.success && recRes.data) {
        setRecipients(recRes.data.items);
        setRecipientsTotal(recRes.data.totalCount);
        setRecipientsTotalPages(recRes.data.totalPages);
      }
      if (analyticsRes.success && analyticsRes.data) {
        setAnalytics(analyticsRes.data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [campaignId, recipientStatus, recipientSearch, recipientPage]);

  async function runLifecycleOp(
    op: "start" | "pause" | "resume" | "cancel"
  ) {
    setMutating(true);
    try {
      const res =
        op === "start"
          ? await startCampaignAction({ campaignId })
          : op === "pause"
            ? await pauseCampaignAction({ campaignId })
            : op === "resume"
              ? await resumeCampaignAction({ campaignId })
              : await cancelCampaignAction({ campaignId });

      if (!res.success) {
        toast({
          title: `Failed to ${op} campaign`,
          description: res.error ?? "Action blocked.",
          tone: "danger",
        });
        return false;
      }

      toast({
        title: `Campaign ${op === "start" ? "launched" : `${op}d`}`,
        tone: op === "cancel" ? "info" : "success",
      });
      await loadAll();
      return true;
    } finally {
      setMutating(false);
    }
  }

  async function duplicate() {
    setMutating(true);
    try {
      const res = await duplicateCampaignAction({ campaignId });
      if (!res.success || !res.data) {
        toast({
          title: "Duplicate failed",
          description: res.error ?? "Unable to duplicate campaign.",
          tone: "danger",
        });
        return null;
      }
      toast({
        title: "Campaign duplicated",
        description: `Created draft "${res.data.campaign.name}".`,
        tone: "success",
      });
      return res.data.campaign.id;
    } finally {
      setMutating(false);
    }
  }

  async function deleteDraft() {
    setMutating(true);
    try {
      const res = await deleteCampaignAction({ campaignId });
      if (!res.success) {
        toast({
          title: "Delete failed",
          description: res.error ?? "Only Draft or Cancelled campaigns can be deleted.",
          tone: "danger",
        });
        return false;
      }
      toast({ title: "Campaign deleted", tone: "info" });
      return true;
    } finally {
      setMutating(false);
    }
  }

  return {
    campaignDto,
    campaignUi,
    analytics: analytics ?? campaignDto?.analytics ?? null,
    readiness,
    recipients,
    recipientsTotal,
    recipientsTotalPages,
    recipientPage,
    recipientPageSize,
    setRecipientPage,
    recipientStatus,
    setRecipientStatus: (v: "ALL" | CampaignRecipientStatusCode) => {
      setRecipientStatus(v);
      setRecipientPage(1);
    },
    recipientSearch,
    setRecipientSearch: (v: string) => {
      setRecipientSearch(v);
      setRecipientPage(1);
    },
    loading,
    mutating,
    refresh: loadAll,
    start: () => runLifecycleOp("start"),
    pause: () => runLifecycleOp("pause"),
    resume: () => runLifecycleOp("resume"),
    cancel: () => runLifecycleOp("cancel"),
    duplicate,
    deleteDraft,
  };
}
