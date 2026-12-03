"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { FormModal } from "@/components/shared/form-modal";
import { StatusBadge } from "@/components/shared/status-badge";
import { TemplatePreview } from "@/components/shared/template-preview";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCrmState } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { previewCampaignAudienceAction } from "../actions/preview-campaign-audience.action";
import { validateCampaignAction } from "../actions/validate-campaign.action";
import {
  CAMPAIGN_TIMEZONES,
  CONTACT_VARIABLE_FIELD_OPTIONS,
} from "../constants/campaign.constants";
import type { CampaignSaveFormPayload } from "../hooks/use-campaigns-manager";
import {
  campaignDetailsSchema,
  campaignScheduleSchema,
  type CampaignDetailsValues,
  type CampaignScheduleValues,
} from "../schemas/campaign.schema";
import {
  isTemplateCompatibleWithAccount,
  resolveRecipientTemplateParameters,
  validateScheduleDateTime,
} from "../services/campaign.helpers";
import type {
  AudiencePreviewResult,
  CampaignCategoryCode,
  CampaignDTO,
  CampaignRuntimeReadiness,
  CampaignValidationResult,
} from "../types/campaign.types";

const WIZARD_STEPS = [
  "1. Basic Info",
  "2. Audience",
  "3. Message",
  "4. Schedule",
  "5. Review",
] as const;

interface CampaignWizardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingCampaign?: CampaignDTO | null;
  initialGroupId?: string | null;
  readiness: CampaignRuntimeReadiness;
  saving?: boolean;
  onSaveCampaign: (
    editingId: string | null,
    payload: CampaignSaveFormPayload
  ) => Promise<CampaignDTO | null>;
}

export function CampaignWizardModal({
  open,
  onOpenChange,
  editingCampaign,
  initialGroupId,
  readiness,
  saving = false,
  onSaveCampaign,
}: CampaignWizardModalProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={
        editingCampaign
          ? `Edit Draft: ${editingCampaign.name}`
          : "Create WhatsApp Campaign"
      }
      description="Configure sender account, WhatsApp-consented audience, approved template mappings, and asynchronous dispatch."
      maxWidthClass="max-w-3xl"
    >
      {open ? (
        <CampaignWizardContent
          key={editingCampaign?.id ?? initialGroupId ?? "new"}
          editingCampaign={editingCampaign}
          initialGroupId={initialGroupId}
          readiness={readiness}
          saving={saving}
          onClose={() => onOpenChange(false)}
          onSaveCampaign={onSaveCampaign}
        />
      ) : null}
    </FormModal>
  );
}

function CampaignWizardContent({
  editingCampaign,
  initialGroupId,
  readiness,
  saving,
  onClose,
  onSaveCampaign,
}: {
  editingCampaign?: CampaignDTO | null;
  initialGroupId?: string | null;
  readiness: CampaignRuntimeReadiness;
  saving: boolean;
  onClose: () => void;
  onSaveCampaign: CampaignWizardModalProps["onSaveCampaign"];
}) {
  const { contacts, groups, templates, whatsappAccounts } = useCrmState();

  const [step, setStep] = useState(1);
  const [whatsappAccountId, setWhatsappAccountId] = useState<string>(
    editingCampaign?.whatsappAccountId ??
      whatsappAccounts.find((a) => a.connectionStatus === "Connected")?.id ??
      whatsappAccounts[0]?.id ??
      ""
  );
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>(
    editingCampaign?.selectedGroupIds ?? (initialGroupId ? [initialGroupId] : [])
  );
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>(
    editingCampaign?.selectedContactIds ?? []
  );
  const [filterTag, setFilterTag] = useState(
    editingCampaign?.audienceFilters?.tags?.[0] ?? ""
  );
  const [filterCountry, setFilterCountry] = useState(
    editingCampaign?.audienceFilters?.country ?? ""
  );
  const [filterLeadStatus, setFilterLeadStatus] = useState(
    editingCampaign?.audienceFilters?.leadStatus ?? ""
  );

  const approvedCompatibleTemplates = useMemo(
    () =>
      templates.filter(
        (t) =>
          t.status === "Approved" &&
          isTemplateCompatibleWithAccount(
            t.whatsappAccountId ?? null,
            whatsappAccountId || null
          )
      ),
    [templates, whatsappAccountId]
  );

  const [templateId, setTemplateId] = useState<string>(
    editingCampaign?.templateId || approvedCompatibleTemplates[0]?.id || ""
  );
  const effectiveTemplateId = approvedCompatibleTemplates.some(
    (t) => t.id === templateId
  )
    ? templateId
    : approvedCompatibleTemplates[0]?.id ?? "";

  const selectedTemplate = useMemo(
    () =>
      approvedCompatibleTemplates.find((t) => t.id === effectiveTemplateId) ??
      null,
    [approvedCompatibleTemplates, effectiveTemplateId]
  );

  const [variableMappings, setVariableMappings] = useState<
    Record<string, string>
  >(
    editingCampaign
      ? Object.fromEntries(
          editingCampaign.variableMappings.map((vm) => [
            vm.variableKey,
            vm.sourceField,
          ])
        )
      : { "1": "{{contact.name}}" }
  );
  const [variableFallbacks, setVariableFallbacks] = useState<
    Record<string, string>
  >(
    editingCampaign
      ? Object.fromEntries(
          editingCampaign.variableMappings
            .filter((vm) => vm.defaultValue)
            .map((vm) => [vm.variableKey, vm.defaultValue ?? ""])
        )
      : {}
  );

  const [audiencePreview, setAudiencePreview] =
    useState<AudiencePreviewResult | null>(null);
  const [audienceLoading, setAudienceLoading] = useState(false);
  const [validationResult, setValidationResult] =
    useState<CampaignValidationResult | null>(null);
  const [validating, setValidating] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  const initialCatUi = editingCampaign
    ? ((editingCampaign.category.charAt(0) +
        editingCampaign.category.slice(1).toLowerCase()) as CampaignDetailsValues["category"])
    : "Promotional";

  const detailsForm = useForm<CampaignDetailsValues>({
    resolver: zodResolver(campaignDetailsSchema),
    defaultValues: {
      name: editingCampaign?.name ?? "",
      description: editingCampaign?.description ?? "",
      category: initialCatUi,
      internalNotes: editingCampaign?.internalNotes ?? "",
    },
  });

  const existingDate = editingCampaign?.scheduledAt
    ? editingCampaign.scheduledAt.slice(0, 10)
    : "";
  const existingTime = editingCampaign?.scheduledAt
    ? editingCampaign.scheduledAt.slice(11, 16)
    : "10:00";

  const scheduleForm = useForm<CampaignScheduleValues>({
    resolver: zodResolver(campaignScheduleSchema),
    defaultValues: {
      mode: editingCampaign?.scheduledAt ? "later" : "now",
      date: existingDate,
      time: existingTime,
      timezone: editingCampaign?.timezone ?? "Asia/Kolkata",
      confirmedPolicy: Boolean(editingCampaign),
    },
  });

  const categoryWatch = useWatch({
    control: detailsForm.control,
    name: "category",
  });
  const scheduleMode = useWatch({
    control: scheduleForm.control,
    name: "mode",
  });
  const scheduleDate = useWatch({
    control: scheduleForm.control,
    name: "date",
  });
  const scheduleTime = useWatch({
    control: scheduleForm.control,
    name: "time",
  });
  const scheduleTimezone = useWatch({
    control: scheduleForm.control,
    name: "timezone",
  });
  const confirmedPolicy = useWatch({
    control: scheduleForm.control,
    name: "confirmedPolicy",
  });

  const categoryCode = categoryWatch.toUpperCase() as CampaignCategoryCode;
  const audienceFilters = useMemo(
    () => ({
      tags: filterTag.trim() ? [filterTag.trim()] : [],
      country: filterCountry.trim() || undefined,
      leadStatus: filterLeadStatus.trim() || undefined,
    }),
    [filterTag, filterCountry, filterLeadStatus]
  );

  // Refresh server audience estimate cleanly whenever Step 2 inputs change
  useEffect(() => {
    let cancelled = false;
    void previewCampaignAudienceAction({
      category: categoryCode,
      selectedContactIds,
      selectedGroupIds,
      audienceFilters,
    }).then((res) => {
      if (!cancelled) {
        setAudienceLoading(false);
        if (res.success && res.data) {
          setAudiencePreview(res.data);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [categoryCode, selectedContactIds, selectedGroupIds, audienceFilters]);

  const templateVars = useMemo(
    () => selectedTemplate?.variables ?? [],
    [selectedTemplate]
  );
  const allVariablesConfigured = templateVars.every(
    (v) =>
      Boolean(variableMappings[v]?.trim()) ||
      Boolean(variableFallbacks[v]?.trim())
  );

  const previewSampleValues = useMemo(() => {
    const sample = audiencePreview?.sampleRecipients[0];
    const resolved = resolveRecipientTemplateParameters(
      templateVars,
      templateVars.map((v) => ({
        variableKey: v,
        sourceField: variableMappings[v] ?? "",
        defaultValue:
          variableFallbacks[v] ?? selectedTemplate?.sampleValues[v] ?? "",
      })),
      {
        fullName: sample?.name ?? "Ananya Sharma",
        company: sample?.company ?? "Acme Corp",
        city: sample?.city ?? "Bengaluru",
        country: sample?.country ?? "India",
        email: sample?.email ?? "customer@example.com",
        normalizedPhoneNumber: sample?.phone ?? "+919876543210",
      }
    );
    return Object.fromEntries(templateVars.map((k, idx) => [k, resolved[idx]]));
  }, [
    templateVars,
    variableMappings,
    variableFallbacks,
    selectedTemplate,
    audiencePreview,
  ]);

  const scheduledIso =
    scheduleMode === "later" && scheduleDate && scheduleTime
      ? `${scheduleDate}T${scheduleTime}:00`
      : undefined;

  async function runServerValidation(mode: "now" | "later" | "draft") {
    setValidating(true);
    try {
      const res = await validateCampaignAction({
        category: categoryCode,
        whatsappAccountId: whatsappAccountId || null,
        templateId: effectiveTemplateId || undefined,
        selectedContactIds,
        selectedGroupIds,
        audienceFilters,
        variableMappings,
        variableFallbacks,
        mode,
        scheduledAt: mode === "later" ? scheduledIso : undefined,
        timezone: scheduleTimezone,
      });
      if (res.success && res.data) {
        setValidationResult(res.data);
        return res.data;
      }
      return null;
    } finally {
      setValidating(false);
    }
  }

  async function handleNext() {
    setStepError(null);
    if (step === 1) {
      const ok = await detailsForm.trigger();
      if (!ok) return;
    }
    if (step === 2) {
      const eligible = audiencePreview?.eligibleCount ?? 0;
      if (eligible === 0) {
        setStepError(
          "Select at least one group, contact, or filter yielding eligible WhatsApp-consented recipients."
        );
        return;
      }
    }
    if (step === 3) {
      if (!selectedTemplate) {
        setStepError(
          "Select an APPROVED template compatible with your WhatsApp account."
        );
        return;
      }
      if (!allVariablesConfigured) {
        setStepError(
          "Map a contact attribute or fallback value for every template variable."
        );
        return;
      }
    }
    if (step === 4) {
      const ok = await scheduleForm.trigger();
      if (!ok) return;
      if (scheduleMode === "later") {
        if (!scheduledIso) {
          setStepError("Select a valid date and time.");
          return;
        }
        const check = validateScheduleDateTime(scheduledIso);
        if (!check.valid) {
          setStepError(check.error ?? "Schedule time cannot be in the past.");
          return;
        }
      }
      await runServerValidation(scheduleMode);
    }
    setStep((s) => Math.min(5, s + 1));
  }

  async function handleFinalSubmit(targetMode: "draft" | "now" | "later") {
    setStepError(null);
    const detailsValid = await detailsForm.trigger();
    if (!detailsValid) {
      setStep(1);
      return;
    }
    if (!effectiveTemplateId) {
      setStepError("Select an approved template in Step 3.");
      setStep(3);
      return;
    }
    if (targetMode !== "draft") {
      const schedValid = await scheduleForm.trigger();
      if (!schedValid) {
        setStep(4);
        return;
      }
    }

    const details = detailsForm.getValues();
    const saved = await onSaveCampaign(editingCampaign?.id ?? null, {
      name: details.name,
      description: details.description,
      category: details.category.toUpperCase() as CampaignCategoryCode,
      internalNotes: details.internalNotes,
      whatsappAccountId: whatsappAccountId || null,
      templateId: effectiveTemplateId,
      selectedContactIds,
      selectedGroupIds,
      audienceFilters,
      variableMappings,
      variableFallbacks,
      mode: targetMode,
      scheduledAt: targetMode === "later" ? scheduledIso : undefined,
      timezone: scheduleTimezone,
    });
    if (saved) {
      onClose();
    }
  }

  return (
    <div className="space-y-4">
      {/* Stepper */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {WIZARD_STEPS.map((label, idx) => {
          const num = idx + 1;
          const active = step === num;
          const done = step > num;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setStep(num)}
              className={cn(
                "rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : done
                    ? "bg-primary-light text-primary-light-foreground"
                    : "bg-secondary text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Step 1: Basic Info & Account */}
      {step === 1 ? (
        <div className="space-y-3.5 py-1">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Campaign Name <span className="text-danger">*</span>
              </label>
              <Input
                placeholder="e.g. Winter VIP Announcement"
                {...detailsForm.register("name")}
              />
              {detailsForm.formState.errors.name ? (
                <p className="text-[11px] text-danger">
                  {detailsForm.formState.errors.name.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Campaign Type
              </label>
              <Select {...detailsForm.register("category")}>
                <option value="Promotional">Promotional (Opt-in Required)</option>
                <option value="Utility">Utility (Service Updates)</option>
                <option value="Onboarding">Onboarding (Opt-in Required)</option>
                <option value="Retention">Retention (Opt-in Required)</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              Sender WhatsApp Account
            </label>
            <Select
              value={whatsappAccountId}
              onChange={(e) => setWhatsappAccountId(e.target.value)}
            >
              <option value="">Workspace Default (Env / Primary WABA)</option>
              {whatsappAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.businessName} · {acc.phoneNumber} ({acc.connectionStatus})
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              Description <span className="text-danger">*</span>
            </label>
            <Textarea
              rows={2}
              placeholder="Summarize the target audience and campaign objective..."
              {...detailsForm.register("description")}
            />
            {detailsForm.formState.errors.description ? (
              <p className="text-[11px] text-danger">
                {detailsForm.formState.errors.description.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              Internal Notes
            </label>
            <Input
              placeholder="Optional compliance or coordination notes..."
              {...detailsForm.register("internalNotes")}
            />
          </div>
        </div>
      ) : null}

      {/* Step 2: Audience Selection */}
      {step === 2 ? (
        <div className="space-y-4 py-1">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Groups */}
            <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
              <p className="text-xs font-semibold text-foreground">
                Contact Groups ({selectedGroupIds.length} selected)
              </p>
              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {groups.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">
                    No groups configured yet.
                  </p>
                ) : (
                  groups.map((grp) => {
                    const checked = selectedGroupIds.includes(grp.id);
                    return (
                      <label
                        key={grp.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs cursor-pointer hover:bg-accent/40"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <Checkbox
                            checked={checked}
                            ariaLabel={`Select group ${grp.name}`}
                            onCheckedChange={(val) => {
                              setAudienceLoading(true);
                              setSelectedGroupIds((prev) =>
                                val
                                  ? [...prev, grp.id]
                                  : prev.filter((id) => id !== grp.id)
                              );
                            }}
                          />
                          <span className="truncate font-medium text-foreground">
                            {grp.name}
                          </span>
                        </span>
                        <span className="text-[10.5px] text-tertiary capitalize">
                          {grp.type}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            {/* Individual Contacts */}
            <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
              <p className="text-xs font-semibold text-foreground">
                Individual Contacts ({selectedContactIds.length} selected)
              </p>
              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {contacts.slice(0, 40).map((c) => {
                  const checked = selectedContactIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs cursor-pointer hover:bg-accent/40"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Checkbox
                          checked={checked}
                          ariaLabel={`Select contact ${c.name}`}
                          onCheckedChange={(val) => {
                            setAudienceLoading(true);
                            setSelectedContactIds((prev) =>
                              val
                                ? [...prev, c.id]
                                : prev.filter((id) => id !== c.id)
                            );
                          }}
                        />
                        <span className="truncate text-foreground">{c.name}</span>
                      </span>
                      <span className="text-[10.5px] text-tertiary">
                        {c.optInStatus === "opted_in"
                          ? "Opted in"
                          : c.optInStatus === "opted_out"
                            ? "Opted out"
                            : "Pending"}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Tag & Attribute Filters */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">
                Filter by Contact Tag
              </label>
              <Input
                value={filterTag}
                onChange={(e) => {
                  setAudienceLoading(true);
                  setFilterTag(e.target.value);
                }}
                placeholder="e.g. VIP"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">
                Filter by Country
              </label>
              <Input
                value={filterCountry}
                onChange={(e) => {
                  setAudienceLoading(true);
                  setFilterCountry(e.target.value);
                }}
                placeholder="e.g. India"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">
                Filter by Lead Status
              </label>
              <Select
                value={filterLeadStatus}
                onChange={(e) => {
                  setAudienceLoading(true);
                  setFilterLeadStatus(e.target.value);
                }}
                className="h-8 text-xs"
              >
                <option value="">Any Lead Status</option>
                <option value="NEW">New</option>
                <option value="CONTACTED">Contacted</option>
                <option value="QUALIFIED">Qualified</option>
                <option value="CUSTOMER">Customer</option>
              </Select>
            </div>
          </div>

          {/* Real Server Eligibility Summary */}
          <div className="rounded-lg border border-border bg-primary-light/30 p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-foreground">
                <Users className="h-4 w-4 text-primary" />
                <span>Estimated Eligible Audience</span>
              </span>
              {audienceLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              ) : (
                <StatusBadge
                  label={`${audiencePreview?.eligibleCount ?? 0} Eligible`}
                  tone={
                    (audiencePreview?.eligibleCount ?? 0) > 0
                      ? "success"
                      : "warning"
                  }
                />
              )}
            </div>
            <p className="text-[11.5px] text-muted-foreground">
              Matched {audiencePreview?.totalMatched ?? 0} · Excluded Opted-Out:{" "}
              {audiencePreview?.optedOutCount ?? 0} · Excluded Missing Consent:{" "}
              {audiencePreview?.missingConsentCount ?? 0} · Invalid E.164:{" "}
              {audiencePreview?.invalidPhoneCount ?? 0}
            </p>
          </div>
        </div>
      ) : null}

      {/* Step 3: Approved Template & Variables */}
      {step === 3 ? (
        <div className="grid grid-cols-1 gap-4 py-1 md:grid-cols-2">
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Approved WhatsApp Template <span className="text-danger">*</span>
              </label>
              <Select
                value={effectiveTemplateId}
                onChange={(e) => setTemplateId(e.target.value)}
              >
                {approvedCompatibleTemplates.length === 0 ? (
                  <option value="">
                    No APPROVED templates compatible with selected account
                  </option>
                ) : (
                  approvedCompatibleTemplates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name} ({tpl.category} · {tpl.language})
                    </option>
                  ))
                )}
              </Select>
              <p className="text-[11px] text-tertiary">
                Only Meta-approved templates compatible with your sender account are listed.
              </p>
            </div>

            {selectedTemplate && templateVars.length > 0 ? (
              <div className="space-y-2.5 rounded-lg border border-border bg-background/60 p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  <span>Variable Mapping & Fallbacks</span>
                </p>
                {templateVars.map((v) => (
                  <div
                    key={v}
                    className="space-y-1 rounded-md border border-border bg-card p-2"
                  >
                    <span className="font-mono text-[11px] font-semibold text-foreground">
                      {`{{${v}}}`}
                    </span>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      <Select
                        value={variableMappings[v] ?? ""}
                        onChange={(e) =>
                          setVariableMappings((prev) => ({
                            ...prev,
                            [v]: e.target.value,
                          }))
                        }
                        className="h-7 text-[11.5px]"
                      >
                        <option value="">Static Fallback Only</option>
                        {CONTACT_VARIABLE_FIELD_OPTIONS.map((opt) => (
                          <option key={opt.token} value={opt.token}>
                            {opt.label}
                          </option>
                        ))}
                      </Select>
                      <Input
                        value={variableFallbacks[v] ?? ""}
                        onChange={(e) =>
                          setVariableFallbacks((prev) => ({
                            ...prev,
                            [v]: e.target.value,
                          }))
                        }
                        placeholder="Fallback value (e.g. Customer)"
                        className="h-7 text-[11.5px]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">
              Live Template Preview
            </p>
            {selectedTemplate ? (
              <TemplatePreview
                headerType={selectedTemplate.headerType}
                headerText={selectedTemplate.headerText}
                body={selectedTemplate.body}
                footer={selectedTemplate.footer}
                sampleValues={previewSampleValues}
                buttons={selectedTemplate.buttons}
              />
            ) : (
              <div className="rounded-lg border border-border bg-background/60 p-6 text-center text-xs text-muted-foreground">
                Approve or sync a WhatsApp template first to preview and launch campaigns.
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Step 4: Schedule */}
      {step === 4 ? (
        <div className="space-y-4 py-1">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => scheduleForm.setValue("mode", "now")}
              className={cn(
                "rounded-lg border p-3 text-left transition-colors cursor-pointer",
                scheduleMode === "now"
                  ? "border-primary bg-primary-light/50"
                  : "border-border hover:bg-accent/50"
              )}
            >
              <p className="text-xs font-semibold text-foreground">
                Send Immediately
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Enqueue recipients into BullMQ campaign workers right away.
              </p>
            </button>
            <button
              type="button"
              onClick={() => scheduleForm.setValue("mode", "later")}
              className={cn(
                "rounded-lg border p-3 text-left transition-colors cursor-pointer",
                scheduleMode === "later"
                  ? "border-primary bg-primary-light/50"
                  : "border-border hover:bg-accent/50"
              )}
            >
              <p className="text-xs font-semibold text-foreground">
                Schedule for Later
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Dispatch automatically at a future date and timezone.
              </p>
            </button>
          </div>

          {scheduleMode === "later" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">
                  Date
                </label>
                <Input type="date" {...scheduleForm.register("date")} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">
                  Time
                </label>
                <Input type="time" {...scheduleForm.register("time")} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">
                  Timezone
                </label>
                <Select {...scheduleForm.register("timezone")}>
                  {CAMPAIGN_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Timezone Reference
              </label>
              <Select {...scheduleForm.register("timezone")}>
                {CAMPAIGN_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <label className="flex items-start gap-2.5 rounded-lg border border-border bg-background/60 p-3 text-xs cursor-pointer">
            <Checkbox
              checked={confirmedPolicy}
              ariaLabel="Confirm WhatsApp opt-in and template policy compliance"
              onCheckedChange={(val) =>
                scheduleForm.setValue("confirmedPolicy", Boolean(val), {
                  shouldValidate: true,
                })
              }
              className="mt-0.5"
            />
            <span className="text-muted-foreground leading-relaxed">
              Confirm recipients match WhatsApp opt-in consent requirements and
              messages use approved Meta templates.
            </span>
          </label>
          {scheduleForm.formState.errors.confirmedPolicy ? (
            <p className="text-[11px] text-danger">
              {scheduleForm.formState.errors.confirmedPolicy.message}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Step 5: Review */}
      {step === 5 ? (
        <div className="grid grid-cols-1 gap-4 py-1 md:grid-cols-2">
          <div className="space-y-3">
            <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Campaign</span>
                <span className="font-semibold text-foreground">
                  {detailsForm.getValues("name")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Type</span>
                <span className="text-foreground">
                  {detailsForm.getValues("category")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Eligible Recipients</span>
                <span className="font-semibold text-foreground tabular-nums">
                  {validationResult?.eligibleCount ??
                    audiencePreview?.eligibleCount ??
                    0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Schedule</span>
                <span className="text-foreground">
                  {scheduleMode === "later"
                    ? `${scheduleDate} ${scheduleTime} (${scheduleTimezone})`
                    : "Immediate BullMQ Queue"}
                </span>
              </div>
            </div>

            {validating ? (
              <div className="flex items-center gap-2 rounded-lg border border-border p-3 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Validating audience, template & runtime readiness...</span>
              </div>
            ) : validationResult ? (
              <div className="space-y-2">
                {validationResult.errors.map((err, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft/50 p-2.5 text-xs text-danger"
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{err}</span>
                  </div>
                ))}
                {validationResult.warnings.map((w, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 rounded-lg border border-amber-200/70 bg-warning-soft/50 p-2.5 text-xs text-amber-900 dark:text-amber-200"
                  >
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                    <span>{w}</span>
                  </div>
                ))}
                {validationResult.valid ? (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200/70 bg-primary-light/50 p-2.5 text-xs text-foreground">
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                    <span>All compliance, template, and queue checks passed.</span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">
              Final Message Preview
            </p>
            {selectedTemplate ? (
              <TemplatePreview
                headerType={selectedTemplate.headerType}
                headerText={selectedTemplate.headerText}
                body={selectedTemplate.body}
                footer={selectedTemplate.footer}
                sampleValues={previewSampleValues}
                buttons={selectedTemplate.buttons}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {stepError ? (
        <p className="text-xs font-medium text-danger">{stepError}</p>
      ) : null}

      {/* Footer Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={step === 1 || saving}
          onClick={() => {
            setStepError(null);
            setStep((s) => Math.max(1, s - 1));
          }}
        >
          Back
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </Button>
          {step < 5 ? (
            <Button type="button" size="sm" onClick={() => void handleNext()}>
              Continue
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving || !effectiveTemplateId}
                onClick={() => void handleFinalSubmit("draft")}
              >
                {saving ? "Saving..." : "Save as Draft"}
              </Button>
              {!editingCampaign ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={
                    saving ||
                    !readiness.canDispatch ||
                    !validationResult?.valid
                  }
                  onClick={() => void handleFinalSubmit(scheduleMode)}
                  className="gap-1.5"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {scheduleMode === "later"
                      ? "Schedule Campaign"
                      : "Launch Campaign"}
                  </span>
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
