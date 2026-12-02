"use client";

import { useCallback, useEffect, useState } from "react";
import { cancelCampaignAction } from "../actions/cancel-campaign.action";
import { createCampaignAction } from "../actions/create-campaign.action";
import { deleteCampaignAction } from "../actions/delete-campaign.action";
import { duplicateCampaignAction } from "../actions/duplicate-campaign.action";
import { getCampaignsAction } from "../actions/get-campaigns.action";
import { pauseCampaignAction } from "../actions/pause-campaign.action";
import { resumeCampaignAction } from "../actions/resume-campaign.action";
import { startCampaignAction } from "../actions/start-campaign.action";
import { updateCampaignAction } from "../actions/update-campaign.action";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import type { Campaign } from "@/types/crm";
import type {
  CampaignAudienceFilters,
  CampaignCategoryCode,
  CampaignDTO,
  CampaignRuntimeReadiness,
  CampaignStatusCode,
} from "../types/campaign.types";

export interface CampaignSaveFormPayload {
  name: string;
  description: string;
  category: CampaignCategoryCode;
  internalNotes: string;
  whatsappAccountId: string | null;
  templateId: string;
  selectedContactIds: string[];
  selectedGroupIds: string[];
  audienceFilters: CampaignAudienceFilters;
  variableMappings: Record<string, string>;
  variableFallbacks: Record<string, string>;
  mode: "now" | "later" | "draft";
  scheduledAt?: string;
  timezone: string;
}

export function useCampaignsManager() {
  const { campaigns: storeCampaigns } = useCrmState();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | CampaignStatusCode>(
    "ALL"
  );
  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | CampaignCategoryCode
  >("ALL");
  const [sortBy, setSortBy] = useState<
    "createdAt" | "name" | "scheduledAt" | "status"
  >("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [items, setItems] = useState<Campaign[]>(storeCampaigns);
  const [dtoItems, setDtoItems] = useState<CampaignDTO[]>([]);
  const [totalCount, setTotalCount] = useState(storeCampaigns.length);
  const [totalPages, setTotalPages] = useState(1);
  const [kpis, setKpis] = useState({
    total: storeCampaigns.length,
    active: storeCampaigns.filter(
      (c) =>
        c.status === "Queued" ||
        c.status === "Processing" ||
        c.status === "Running" ||
        c.status === "Paused"
    ).length,
    scheduled: storeCampaigns.filter((c) => c.status === "Scheduled").length,
    completed: storeCampaigns.filter((c) => c.status === "Completed").length,
    failed: storeCampaigns.filter((c) => c.status === "Failed").length,
  });
  const [readiness, setReadiness] = useState<CampaignRuntimeReadiness>({
    metaConfigured: false,
    redisConfigured: false,
    canDispatch: false,
    reason: null,
  });

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const fetchCampaigns = useCallback(
    async (opts?: { pageOverride?: number; silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      try {
        const targetPage = opts?.pageOverride ?? page;
        const res = await getCampaignsAction({
          search,
          status: statusFilter,
          category: categoryFilter,
          sortBy,
          sortDir,
          page: targetPage,
          pageSize,
        });
        if (res.success && res.data) {
          setItems(res.data.uiItems);
          setDtoItems(res.data.items);
          setTotalCount(res.data.totalCount);
          setTotalPages(res.data.totalPages);
          setKpis(res.data.kpis);
          setReadiness(res.data.readiness);
          if (
            !search.trim() &&
            statusFilter === "ALL" &&
            categoryFilter === "ALL" &&
            targetPage === 1
          ) {
            crmActions.replaceCampaigns(res.data.uiItems);
          }
        }
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [search, statusFilter, categoryFilter, sortBy, sortDir, page]
  );

  useEffect(() => {
    let cancelled = false;
    void getCampaignsAction({
      search,
      status: statusFilter,
      category: categoryFilter,
      sortBy,
      sortDir,
      page,
      pageSize,
    }).then((res) => {
      if (!cancelled && res.success && res.data) {
        setItems(res.data.uiItems);
        setDtoItems(res.data.items);
        setTotalCount(res.data.totalCount);
        setTotalPages(res.data.totalPages);
        setKpis(res.data.kpis);
        setReadiness(res.data.readiness);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [search, statusFilter, categoryFilter, sortBy, sortDir, page]);

  async function saveCampaign(
    editingId: string | null,
    payload: CampaignSaveFormPayload
  ): Promise<CampaignDTO | null> {
    setSaving(true);
    try {
      if (editingId) {
        const res = await updateCampaignAction({
          campaignId: editingId,
          name: payload.name,
          description: payload.description,
          category: payload.category,
          internalNotes: payload.internalNotes,
          whatsappAccountId: payload.whatsappAccountId,
          templateId: payload.templateId,
          selectedContactIds: payload.selectedContactIds,
          selectedGroupIds: payload.selectedGroupIds,
          audienceFilters: payload.audienceFilters,
          variableMappings: payload.variableMappings,
          variableFallbacks: payload.variableFallbacks,
          timezone: payload.timezone,
          scheduledAt: payload.scheduledAt ?? null,
        });
        if (!res.success || !res.data) {
          toast({
            title: "Unable to update campaign",
            description: res.error ?? "Review campaign configuration.",
            tone: "danger",
          });
          return null;
        }
        toast({
          title: "Campaign draft updated",
          description: `"${res.data.campaign.name}" saved.`,
          tone: "success",
        });
        await fetchCampaigns({ silent: true });
        return res.data.campaign;
      }

      const res = await createCampaignAction(payload);
      if (!res.success || !res.data) {
        toast({
          title: "Unable to create campaign",
          description: res.error ?? "Check campaign settings.",
          tone: "danger",
        });
        return null;
      }

      toast({
        title:
          res.data.campaign.status === "DRAFT"
            ? "Campaign saved as draft"
            : res.data.campaign.status === "SCHEDULED"
              ? "Campaign scheduled"
              : "Campaign queued for dispatch",
        description: `"${res.data.campaign.name}" (${res.data.campaign.analytics.totalTargeted} targeted recipient(s)).`,
        tone: "success",
      });

      setPage(1);
      await fetchCampaigns({ pageOverride: 1, silent: true });
      return res.data.campaign;
    } finally {
      setSaving(false);
    }
  }

  async function duplicateCampaign(campaignId: string) {
    setActionId(campaignId);
    try {
      const res = await duplicateCampaignAction({ campaignId });
      if (!res.success || !res.data) {
        toast({
          title: "Duplicate failed",
          description: res.error ?? "Could not duplicate campaign.",
          tone: "danger",
        });
        return null;
      }
      toast({
        title: "Campaign duplicated",
        description: `Created draft "${res.data.campaign.name}".`,
        tone: "success",
      });
      await fetchCampaigns({ pageOverride: 1, silent: true });
      return res.data.campaign;
    } finally {
      setActionId(null);
    }
  }

  async function deleteCampaign(campaignId: string) {
    setActionId(campaignId);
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
      await fetchCampaigns({ silent: true });
      return true;
    } finally {
      setActionId(null);
    }
  }

  async function mutateCampaignState(
    campaignId: string,
    op: "start" | "pause" | "resume" | "cancel"
  ) {
    setActionId(campaignId);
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
          title: `Unable to ${op} campaign`,
          description: res.error ?? "Action rejected.",
          tone: "danger",
        });
        return false;
      }

      const labels = {
        start: "Campaign queued for async delivery",
        pause: "Campaign paused",
        resume: "Campaign resumed",
        cancel: "Campaign cancelled",
      };
      toast({
        title: labels[op],
        tone: op === "cancel" ? "info" : "success",
      });
      await fetchCampaigns({ silent: true });
      return true;
    } finally {
      setActionId(null);
    }
  }

  return {
    items,
    dtoItems,
    totalCount,
    totalPages,
    page,
    pageSize,
    setPage,
    search,
    setSearch: (v: string) => {
      setSearch(v);
      setPage(1);
    },
    statusFilter,
    setStatusFilter: (v: "ALL" | CampaignStatusCode) => {
      setStatusFilter(v);
      setPage(1);
    },
    categoryFilter,
    setCategoryFilter: (v: "ALL" | CampaignCategoryCode) => {
      setCategoryFilter(v);
      setPage(1);
    },
    sortBy,
    setSortBy,
    sortDir,
    setSortDir,
    kpis,
    readiness,
    loading,
    saving,
    actionId,
    refresh: () => fetchCampaigns(),
    saveCampaign,
    duplicateCampaign,
    deleteCampaign,
    startCampaign: (id: string) => mutateCampaignState(id, "start"),
    pauseCampaign: (id: string) => mutateCampaignState(id, "pause"),
    resumeCampaign: (id: string) => mutateCampaignState(id, "resume"),
    cancelCampaign: (id: string) => mutateCampaignState(id, "cancel"),
  };
}
