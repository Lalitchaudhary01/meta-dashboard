"use client";

import { useCallback, useEffect, useState } from "react";
import { createTemplateAction } from "../actions/create-template.action";
import { deleteTemplateAction } from "../actions/delete-template.action";
import { duplicateTemplateAction } from "../actions/duplicate-template.action";
import { getTemplateCategoriesAction } from "../actions/get-template-categories.action";
import { getTemplatesAction } from "../actions/get-templates.action";
import { submitTemplateAction } from "../actions/submit-template.action";
import { syncTemplateStatusAction } from "../actions/sync-template-status.action";
import { updateTemplateAction } from "../actions/update-template.action";
import { crmActions, useCrmState } from "@/lib/crm-store";
import { useToast } from "@/providers/toast-provider";
import type { ManagedTemplate, TemplateButton } from "@/types/modules";
import type {
  TemplateCategoryCode,
  TemplateCategoryInfo,
  TemplateMetaEnvironmentInfo,
  TemplateStatusCode,
} from "../types/template.types";

export interface TemplateSavePayload {
  name: string;
  category: "Marketing" | "Utility" | "Authentication";
  language: string;
  headerType: "none" | "text" | "image" | "video" | "document";
  headerText?: string;
  body: string;
  footer?: string;
  buttons: TemplateButton[];
  sampleValues: Record<string, string>;
  whatsappAccountId?: string | null;
  submitAfterCreate: boolean;
}

export function useTemplatesManager() {
  const { templates: storeTemplates } = useCrmState();
  const { toast } = useToast();

  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | TemplateCategoryCode
  >("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | TemplateStatusCode>(
    "ALL"
  );
  const [languageFilter, setLanguageFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [items, setItems] = useState<ManagedTemplate[]>(storeTemplates);
  const [totalCount, setTotalCount] = useState(storeTemplates.length);
  const [totalPages, setTotalPages] = useState(1);
  const [statusCounts, setStatusCounts] = useState({
    total: storeTemplates.length,
    draft: storeTemplates.filter((t) => t.status === "Draft").length,
    pending: storeTemplates.filter((t) => t.status === "Pending").length,
    approved: storeTemplates.filter((t) => t.status === "Approved").length,
    rejected: storeTemplates.filter((t) => t.status === "Rejected").length,
    paused: storeTemplates.filter((t) => t.status === "Paused").length,
    disabled: storeTemplates.filter((t) => t.status === "Disabled").length,
  });
  const [categoriesInfo, setCategoriesInfo] = useState<TemplateCategoryInfo[]>(
    []
  );
  const [environment, setEnvironment] = useState<TemplateMetaEnvironmentInfo>({
    isConfigured: false,
    hasAccessToken: false,
    hasWabaAccount: false,
    apiVersionValid: false,
    missingVariables: [],
    reason: null,
  });

  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchTemplatesPage = useCallback(
    async (opts?: { pageOverride?: number; silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      try {
        const res = await getTemplatesAction({
          search,
          category: categoryFilter,
          language: languageFilter,
          status: statusFilter,
          page: opts?.pageOverride ?? page,
          pageSize,
        });
        if (res.success && res.data) {
          setItems(res.data.managedItems);
          setTotalCount(res.data.totalCount);
          setTotalPages(res.data.totalPages);
          setStatusCounts(res.data.statusCounts);
          setEnvironment(res.data.environment);
          if (
            categoryFilter === "ALL" &&
            statusFilter === "ALL" &&
            languageFilter === "ALL" &&
            !search.trim() &&
            (opts?.pageOverride ?? page) === 1
          ) {
            crmActions.replaceTemplates(res.data.managedItems);
          }
        }
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [search, categoryFilter, languageFilter, statusFilter, page]
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      getTemplatesAction({
        search,
        category: categoryFilter,
        language: languageFilter,
        status: statusFilter,
        page,
        pageSize,
      }),
      getTemplateCategoriesAction(),
    ]).then(([listRes, catRes]) => {
      if (cancelled) return;
      if (listRes.success && listRes.data) {
        setItems(listRes.data.managedItems);
        setTotalCount(listRes.data.totalCount);
        setTotalPages(listRes.data.totalPages);
        setStatusCounts(listRes.data.statusCounts);
        setEnvironment(listRes.data.environment);
      }
      if (catRes.success && catRes.data) {
        setCategoriesInfo(catRes.data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [search, categoryFilter, languageFilter, statusFilter, page]);

  async function saveTemplate(
    editingTemplate: ManagedTemplate | null,
    payload: TemplateSavePayload
  ): Promise<boolean> {
    setSaving(true);
    try {
      if (editingTemplate) {
        const res = await updateTemplateAction({
          id: editingTemplate.id,
          name: payload.name,
          category: payload.category,
          language: payload.language,
          headerType: payload.headerType,
          headerText: payload.headerText ?? "",
          body: payload.body,
          footer: payload.footer ?? "",
          buttons: payload.buttons,
          sampleValues: payload.sampleValues,
          whatsappAccountId: payload.whatsappAccountId ?? null,
        });

        if (!res.success || !res.data) {
          toast({
            title: "Unable to update template",
            description: res.error ?? "Check template fields and try again.",
            tone: "danger",
          });
          return false;
        }

        if (payload.submitAfterCreate) {
          const submitRes = await submitTemplateAction({
            id: res.data.managed.id,
            whatsappAccountId: payload.whatsappAccountId ?? undefined,
          });
          if (!submitRes.success) {
            toast({
              title: "Template updated as Draft",
              description:
                submitRes.error ??
                "Saved changes locally; Meta Cloud API submission requires valid credentials.",
              tone: "warning",
            });
          } else {
            toast({
              title: "Updated & submitted to Meta",
              description: submitRes.data?.message,
              tone: "success",
            });
          }
        } else {
          toast({
            title: "Template updated",
            description: `"${res.data.managed.name}" saved as Draft.`,
            tone: "success",
          });
        }
      } else {
        const res = await createTemplateAction({
          name: payload.name,
          category: payload.category,
          language: payload.language,
          headerType: payload.headerType,
          headerText: payload.headerText ?? "",
          body: payload.body,
          footer: payload.footer ?? "",
          buttons: payload.buttons,
          sampleValues: payload.sampleValues,
          whatsappAccountId: payload.whatsappAccountId ?? null,
          submitAfterCreate: payload.submitAfterCreate,
        });

        if (!res.success || !res.data) {
          toast({
            title: "Unable to create template",
            description: res.error ?? "Check template fields and try again.",
            tone: "danger",
          });
          return false;
        }

        const note = res.data.submissionNote;
        toast({
          title:
            res.data.managed.status === "Pending" ||
            res.data.managed.status === "Approved"
              ? "Template created & submitted"
              : "Template draft saved",
          description: note ?? `"${res.data.managed.name}" saved to workspace.`,
          tone:
            payload.submitAfterCreate && res.data.managed.status === "Draft"
              ? "warning"
              : "success",
        });
      }

      await fetchTemplatesPage({ pageOverride: 1, silent: true });
      setPage(1);
      return true;
    } finally {
      setSaving(false);
    }
  }

  async function duplicateTemplate(tpl: ManagedTemplate) {
    const res = await duplicateTemplateAction({ id: tpl.id });
    if (!res.success || !res.data) {
      toast({
        title: "Duplicate failed",
        description: res.error ?? "Could not duplicate template.",
        tone: "danger",
      });
      return null;
    }
    toast({
      title: "Template duplicated",
      description: `Created editable draft "${res.data.managed.name}".`,
      tone: "success",
    });
    await fetchTemplatesPage({ silent: true });
    return res.data.managed;
  }

  async function deleteTemplate(tpl: ManagedTemplate) {
    const res = await deleteTemplateAction({ id: tpl.id });
    if (!res.success || !res.data) {
      toast({
        title: "Delete failed",
        description: res.error ?? "Could not delete template.",
        tone: "danger",
      });
      return false;
    }
    toast({
      title: `Deleted "${tpl.name}"`,
      description: res.data.deletedOnProvider
        ? "Removed from ConnectFlow and Meta WhatsApp Manager."
        : res.data.providerNote ?? "Removed from ConnectFlow library.",
      tone: "info",
    });
    await fetchTemplatesPage({ silent: true });
    return true;
  }

  async function submitTemplate(tpl: ManagedTemplate) {
    setSubmittingId(tpl.id);
    try {
      const res = await submitTemplateAction({
        id: tpl.id,
        whatsappAccountId: tpl.whatsappAccountId ?? undefined,
      });
      if (!res.success || !res.data) {
        toast({
          title: "Meta submission failed",
          description:
            res.error ??
            "Configure Meta Cloud API credentials before submitting.",
          tone: "danger",
        });
        return null;
      }
      toast({
        title: "Submitted to Meta Cloud API",
        description: res.data.message,
        tone: "success",
      });
      await fetchTemplatesPage({ silent: true });
      return res.data.managed;
    } finally {
      setSubmittingId(null);
    }
  }

  async function syncStatuses(templateId?: string) {
    setSyncing(true);
    try {
      const res = await syncTemplateStatusAction({ templateId });
      if (!res.success || !res.data) {
        toast({
          title: "Meta sync unavailable",
          description:
            res.error ??
            "Connect a WhatsApp Business Account or configure Meta credentials first.",
          tone: "warning",
        });
        return;
      }
      toast({
        title: "Templates synced with Meta",
        description: `Checked ${res.data.syncedCount} Meta templates (${res.data.updatedCount} updated locally).`,
        tone: "success",
      });
      await fetchTemplatesPage({ silent: true });
    } finally {
      setSyncing(false);
    }
  }

  return {
    items,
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
    categoryFilter,
    setCategoryFilter: (v: "ALL" | TemplateCategoryCode) => {
      setCategoryFilter(v);
      setPage(1);
    },
    statusFilter,
    setStatusFilter: (v: "ALL" | TemplateStatusCode) => {
      setStatusFilter(v);
      setPage(1);
    },
    languageFilter,
    setLanguageFilter: (v: string) => {
      setLanguageFilter(v);
      setPage(1);
    },
    statusCounts,
    categoriesInfo,
    environment,
    loading,
    saving,
    syncing,
    submittingId,
    refresh: () => fetchTemplatesPage(),
    saveTemplate,
    duplicateTemplate,
    deleteTemplate,
    submitTemplate,
    syncStatuses,
  };
}
