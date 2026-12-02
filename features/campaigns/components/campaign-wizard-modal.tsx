"use client";

import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { FormModal } from "@/components/shared/form-modal";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { WHATSAPP_TEMPLATES } from "@/config/crm-demo-data";
import {
  campaignDetailsSchema,
  campaignScheduleSchema,
  type CampaignDetailsValues,
  type CampaignScheduleValues,
} from "../schemas/campaign.schema";
import {
  computeCampaignAudienceEligibility,
  renderTemplateBody,
} from "../services/campaign.client.service";
import { formatFullPhone } from "@/features/contacts";
import { resolveGroupMembers } from "@/features/contact-groups";
import { cn } from "@/lib/utils";
import type {
  Campaign,
  CampaignRecipient,
  Contact,
  ContactGroup,
} from "@/types/crm";

const WIZARD_STEPS = [
  "1. Details",
  "2. Audience",
  "3. Message",
  "4. Preview",
  "5. Schedule",
] as const;

interface CampaignWizardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contacts: readonly Contact[];
  groups: readonly ContactGroup[];
  initialGroupId?: string | null;
  onCreateCampaign: (campaign: Omit<Campaign, "id" | "createdAt">) => void;
}

export function CampaignWizardModal({
  open,
  onOpenChange,
  contacts,
  groups,
  initialGroupId,
  onCreateCampaign,
}: CampaignWizardModalProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title="Create WhatsApp Campaign"
      description="Configure audience eligibility, approved Meta template variables, and delivery schedule."
      maxWidthClass="max-w-3xl"
    >
      {open ? (
        <CampaignWizardContent
          key={initialGroupId ?? "default"}
          contacts={contacts}
          groups={groups}
          initialGroupId={initialGroupId}
          onClose={() => onOpenChange(false)}
          onCreateCampaign={onCreateCampaign}
        />
      ) : null}
    </FormModal>
  );
}

function CampaignWizardContent({
  contacts,
  groups,
  initialGroupId,
  onClose,
  onCreateCampaign,
}: {
  contacts: readonly Contact[];
  groups: readonly ContactGroup[];
  initialGroupId?: string | null;
  onClose: () => void;
  onCreateCampaign: (campaign: Omit<Campaign, "id" | "createdAt">) => void;
}) {
  const [step, setStep] = useState(1);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>(
    initialGroupId ? [initialGroupId] : []
  );
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [templateId, setTemplateId] = useState(WHATSAPP_TEMPLATES[0].id);
  const [variableMappings, setVariableMappings] = useState<
    Record<string, string>
  >({
    "1": "{{contact.name}}",
    "2": "#ORD-2048",
    "3": "ConnectFlow Store",
  });
  const [sampleIndex, setSampleIndex] = useState(0);

  const detailsForm = useForm<CampaignDetailsValues>({
    resolver: zodResolver(campaignDetailsSchema),
    defaultValues: {
      name: "",
      description: "",
      category: "Promotional",
      internalNotes: "",
    },
  });

  const scheduleForm = useForm<CampaignScheduleValues>({
    resolver: zodResolver(campaignScheduleSchema),
    defaultValues: {
      mode: "now",
      date: "2026-12-05",
      time: "10:00",
      timezone: "Asia/Kolkata",
      confirmedPolicy: false,
    },
  });

  const audience = useMemo(
    () =>
      computeCampaignAudienceEligibility(
        selectedContactIds,
        selectedGroupIds,
        contacts,
        groups
      ),
    [selectedContactIds, selectedGroupIds, contacts, groups]
  );

  const selectedTemplate = useMemo(
    () =>
      WHATSAPP_TEMPLATES.find((t) => t.id === templateId) ??
      WHATSAPP_TEMPLATES[0],
    [templateId]
  );

  const allVariablesFilled = selectedTemplate.variables.every(
    (v) => (variableMappings[v] ?? "").trim().length > 0
  );

  const sampleContact =
    audience.eligibleContacts[sampleIndex] ?? audience.eligibleContacts[0];
  const estimatedCost =
    audience.eligibleContacts.length *
    selectedTemplate.estimatedCostPerMessageUsd;

  async function handleNext() {
    if (step === 1) {
      const ok = await detailsForm.trigger();
      if (!ok) return;
    }
    if (step === 2 && audience.eligibleContacts.length === 0) {
      return;
    }
    if (step === 3 && !allVariablesFilled) {
      return;
    }
    setStep((s) => Math.min(5, s + 1));
  }

  function handleFinalSubmit(scheduleValues: CampaignScheduleValues) {
    const details = detailsForm.getValues();
    const isNow = scheduleValues.mode === "now";

    const selectedGroupNames = groups
      .filter((g) => selectedGroupIds.includes(g.id))
      .map((g) => g.name);

    const audienceLabel =
      selectedGroupNames.length > 0
        ? selectedGroupNames.join(", ")
        : `${audience.eligibleContacts.length} Selected Contact(s)`;

    const recipients: CampaignRecipient[] = audience.eligibleContacts.map(
      (c) => ({
        contactId: c.id,
        name: c.name,
        phone: formatFullPhone(c.countryCode, c.phone),
        status: isNow ? "Delivered" : "Queued",
        updatedAt: isNow
          ? "Just now (Demo)"
          : `${scheduleValues.date} ${scheduleValues.time}`,
      })
    );

    const sentCount = isNow ? recipients.length : 0;
    const deliveredCount = isNow ? recipients.length : 0;

    onCreateCampaign({
      name: details.name,
      description: details.description,
      category: details.category,
      internalNotes: details.internalNotes,
      audienceLabel,
      selectedContactIds,
      selectedGroupIds,
      templateId: selectedTemplate.id,
      variableMappings,
      totalTargeted: audience.totalSelectedContacts,
      eligibleCount: audience.eligibleContacts.length,
      excludedOptOutCount: audience.optedOutContacts.length,
      invalidPhoneCount:
        audience.invalidPhoneContacts.length + audience.pendingContacts.length,
      sent: sentCount,
      delivered: deliveredCount,
      read: 0,
      failed: 0,
      status: isNow ? "Running" : "Scheduled",
      scheduledAt: isNow
        ? undefined
        : `${scheduleValues.date} ${scheduleValues.time}`,
      timezone: scheduleValues.timezone,
      recipients,
      activities: [
        {
          id: "ca-initial",
          title: isNow ? "Demo campaign launched" : "Demo campaign scheduled",
          description: isNow
            ? `Simulated local dispatch for ${recipients.length} opted-in recipient(s).`
            : `Scheduled for ${scheduleValues.date} ${scheduleValues.time} (${scheduleValues.timezone}).`,
          timestamp: "Just now",
        },
      ],
    });

    onClose();
  }

  const scheduleMode = useWatch({
    control: scheduleForm.control,
    name: "mode",
  });
  const confirmedPolicy = useWatch({
    control: scheduleForm.control,
    name: "confirmedPolicy",
  });

  return (
    <div className="space-y-4">
      {/* Wizard Stepper */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {WIZARD_STEPS.map((label, idx) => {
          const num = idx + 1;
          const active = step === num;
          const done = step > num;
          return (
            <span
              key={label}
              className={cn(
                "rounded-md px-2.5 py-1 text-[11px] font-medium",
                active
                  ? "bg-primary text-primary-foreground"
                  : done
                    ? "bg-primary-light text-primary-light-foreground"
                    : "bg-secondary text-muted-foreground"
              )}
            >
              {label}
            </span>
          );
        })}
      </div>

      {/* Step 1: Details */}
      {step === 1 ? (
        <div className="space-y-3.5 py-2">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Campaign Name <span className="text-danger">*</span>
              </label>
              <Input
                placeholder="e.g. New Year VIP Preview"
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
                Campaign Category
              </label>
              <Select {...detailsForm.register("category")}>
                <option value="Promotional">Promotional</option>
                <option value="Utility">Utility</option>
                <option value="Onboarding">Onboarding</option>
                <option value="Retention">Retention</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              Description <span className="text-danger">*</span>
            </label>
            <Textarea
              rows={2}
              placeholder="Summarize campaign goal and target offer..."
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
            <Textarea
              rows={2}
              placeholder="Notes for team reviewers..."
              {...detailsForm.register("internalNotes")}
            />
          </div>
        </div>
      ) : null}

      {/* Step 2: Audience Selection */}
      {step === 2 ? (
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-border p-3 text-xs">
              <p className="text-tertiary">Total selected</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {audience.totalSelectedContacts}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3 text-xs">
              <p className="text-tertiary">Eligible (Opted-in)</p>
              <p className="mt-1 text-lg font-semibold text-primary tabular-nums">
                {audience.eligibleContacts.length}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3 text-xs">
              <p className="text-tertiary">Opted-out excluded</p>
              <p className="mt-1 text-lg font-semibold text-warning tabular-nums">
                {audience.optedOutContacts.length}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3 text-xs">
              <p className="text-tertiary">Pending / Invalid</p>
              <p className="mt-1 text-lg font-semibold text-danger tabular-nums">
                {audience.pendingContacts.length +
                  audience.invalidPhoneContacts.length}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground">
                Contact Groups & Dynamic Segments
              </p>
              <div className="max-h-52 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                {groups.map((grp) => {
                  const checked = selectedGroupIds.includes(grp.id);
                  const count = resolveGroupMembers(grp, contacts).length;
                  return (
                    <label
                      key={grp.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-accent/50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() =>
                            setSelectedGroupIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== grp.id)
                                : [...prev, grp.id]
                            )
                          }
                          ariaLabel={`Select group ${grp.name}`}
                        />
                        <span className="truncate font-medium text-foreground">
                          {grp.name}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] text-tertiary tabular-nums">
                        {count} · {grp.type}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground">
                Individual Contacts
              </p>
              <div className="max-h-52 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                {contacts.map((c) => {
                  const checked = selectedContactIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-accent/50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() =>
                            setSelectedContactIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== c.id)
                                : [...prev, c.id]
                            )
                          }
                          ariaLabel={`Select contact ${c.name}`}
                        />
                        <span className="truncate font-medium text-foreground">
                          {c.name}
                        </span>
                      </span>
                      <StatusBadge
                        label={
                          c.optInStatus === "opted_in"
                            ? "Opted In"
                            : c.optInStatus === "pending"
                              ? "Pending"
                              : "Opted Out"
                        }
                        tone={
                          c.optInStatus === "opted_in"
                            ? "success"
                            : c.optInStatus === "pending"
                              ? "warning"
                              : "danger"
                        }
                        withDot={false}
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {audience.eligibleContacts.length === 0 ? (
            <p className="text-xs text-danger">
              Select at least one group or contact with verified Opted-In status
              to continue.
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Step 3: Message Configuration */}
      {step === 3 ? (
        <div className="grid grid-cols-1 gap-4 py-2 md:grid-cols-2">
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Approved WhatsApp Template
              </label>
              <Select
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                className="text-xs"
              >
                {WHATSAPP_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.category})
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2.5 rounded-lg border border-border bg-background/60 p-3">
              <p className="text-xs font-semibold text-foreground">
                Dynamic Variable Mapping
              </p>
              {selectedTemplate.variables.map((varKey) => (
                <div key={varKey} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono text-muted-foreground">
                      {`{{${varKey}}}`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setVariableMappings((prev) => ({
                          ...prev,
                          [varKey]: "{{contact.name}}",
                        }))
                      }
                      className="text-primary hover:underline cursor-pointer"
                    >
                      Use Customer Name
                    </button>
                  </div>
                  <Input
                    value={variableMappings[varKey] ?? ""}
                    onChange={(e) =>
                      setVariableMappings((prev) => ({
                        ...prev,
                        [varKey]: e.target.value,
                      }))
                    }
                    placeholder={`Value for {{${varKey}}}...`}
                    className="h-8 text-xs"
                  />
                </div>
              ))}
              {!allVariablesFilled ? (
                <p className="text-[11px] text-danger">
                  All template variables are required by Meta policy.
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">
              WhatsApp Message Preview
            </p>
            <div className="rounded-lg border border-border bg-background p-4">
              <div className="rounded-lg border border-emerald-200/70 bg-primary-light/60 p-3.5 text-xs space-y-2 dark:border-emerald-900/50">
                {selectedTemplate.headerType === "image" ? (
                  <div className="flex h-24 items-center justify-center rounded-md border border-border bg-card text-tertiary">
                    <div className="flex flex-col items-center gap-1 text-[11px]">
                      <ImageIcon className="h-5 w-5" />
                      <span>Media Header: {selectedTemplate.headerText}</span>
                    </div>
                  </div>
                ) : selectedTemplate.headerType === "text" ? (
                  <p className="font-semibold text-foreground">
                    {selectedTemplate.headerText}
                  </p>
                ) : null}

                <p className="leading-relaxed text-foreground">
                  {renderTemplateBody(
                    selectedTemplate,
                    variableMappings,
                    sampleContact
                  )}
                </p>

                {selectedTemplate.footer ? (
                  <p className="text-[10.5px] text-muted-foreground">
                    {selectedTemplate.footer}
                  </p>
                ) : null}

                {selectedTemplate.ctaLabel ? (
                  <div className="border-t border-border/70 pt-2 text-center font-medium text-primary">
                    <span className="inline-flex items-center gap-1">
                      <ExternalLink className="h-3 w-3" />
                      {selectedTemplate.ctaLabel}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Step 4: Preview & Policy Validation */}
      {step === 4 ? (
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border p-3 text-xs">
              <p className="text-tertiary">Eligible Recipients</p>
              <p className="mt-1 flex items-center gap-1.5 text-base font-semibold text-foreground tabular-nums">
                <Users className="h-4 w-4 text-primary" />
                {audience.eligibleContacts.length}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3 text-xs">
              <p className="text-tertiary">Template</p>
              <p className="mt-1 truncate font-mono text-xs font-semibold text-foreground">
                {selectedTemplate.name}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3 text-xs">
              <p className="text-tertiary">Est. Meta Messaging Cost</p>
              <p className="mt-1 text-base font-semibold text-foreground tabular-nums">
                ${estimatedCost.toFixed(2)} USD
              </p>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-foreground">
                Sample Recipient Preview
              </span>
              {audience.eligibleContacts.length > 1 ? (
                <Select
                  value={String(sampleIndex)}
                  onChange={(e) => setSampleIndex(Number(e.target.value))}
                  className="h-7 w-44 text-xs"
                >
                  {audience.eligibleContacts.slice(0, 6).map((c, idx) => (
                    <option key={c.id} value={idx}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              ) : null}
            </div>
            <p className="rounded border border-border bg-card p-3 leading-relaxed text-foreground">
              {renderTemplateBody(
                selectedTemplate,
                variableMappings,
                sampleContact
              )}
            </p>
          </div>

          <div className="space-y-1.5 rounded-lg border border-emerald-200/70 bg-primary-light/40 p-3.5 text-xs dark:border-emerald-900/50">
            <p className="flex items-center gap-1.5 font-semibold text-foreground">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              <span>Campaign Safety Checks Passed</span>
            </p>
            <ul className="space-y-1 pl-5 text-muted-foreground list-disc">
              <li>
                {audience.optedOutContacts.length} opted-out contact(s) excluded
                automatically.
              </li>
              <li>Duplicate recipients deduplicated across groups.</li>
              <li>Approved template variables validated.</li>
            </ul>
          </div>
        </div>
      ) : null}

      {/* Step 5: Scheduling & Confirmation */}
      {step === 5 ? (
        <form
          id="campaign-schedule-form"
          onSubmit={scheduleForm.handleSubmit(handleFinalSubmit)}
          className="space-y-4 py-2"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => scheduleForm.setValue("mode", "now")}
              className={cn(
                "rounded-lg border p-3.5 text-left transition-colors cursor-pointer",
                scheduleMode === "now"
                  ? "border-primary bg-primary-light/50"
                  : "border-border hover:bg-accent/50"
              )}
            >
              <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Send Now (Demo Simulation)
              </p>
              <p className="mt-1 text-[11.5px] text-muted-foreground">
                Simulate immediate delivery in the demo dashboard.
              </p>
            </button>

            <button
              type="button"
              onClick={() => scheduleForm.setValue("mode", "later")}
              className={cn(
                "rounded-lg border p-3.5 text-left transition-colors cursor-pointer",
                scheduleMode === "later"
                  ? "border-primary bg-primary-light/50"
                  : "border-border hover:bg-accent/50"
              )}
            >
              <p className="text-xs font-semibold text-foreground">
                Schedule for Later
              </p>
              <p className="mt-1 text-[11.5px] text-muted-foreground">
                Queue campaign for a future date, time, and timezone.
              </p>
            </button>
          </div>

          {scheduleMode === "later" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Date</label>
                <Input type="date" {...scheduleForm.register("date")} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">Time</label>
                <Input type="time" {...scheduleForm.register("time")} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-foreground">
                  Timezone
                </label>
                <Select {...scheduleForm.register("timezone")}>
                  <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                  <option value="America/New_York">America/New_York (EST)</option>
                  <option value="Europe/London">Europe/London (GMT)</option>
                  <option value="UTC">UTC</option>
                </Select>
              </div>
            </div>
          ) : null}

          <div className="rounded-lg border border-amber-200/70 bg-warning-soft/50 p-3.5 text-xs space-y-2 dark:border-amber-900/50">
            <p className="flex items-center gap-1.5 font-semibold text-foreground">
              <AlertTriangle className="h-4 w-4 text-warning" />
              <span>Demo Execution & Meta Policy Confirmation</span>
            </p>
            <p className="text-muted-foreground leading-relaxed">
              This action runs in <strong>Demo Mode</strong> and will not send
              live WhatsApp messages through Meta Cloud API.
            </p>
            <label className="flex items-center gap-2 font-medium text-foreground cursor-pointer">
              <Checkbox
                checked={confirmedPolicy}
                onCheckedChange={(checked) =>
                  scheduleForm.setValue("confirmedPolicy", checked)
                }
                ariaLabel="Confirm WhatsApp campaign policy"
              />
              <span>
                I confirm all {audience.eligibleContacts.length} recipients are
                opted-in and this is a demo execution.
              </span>
            </label>
            {scheduleForm.formState.errors.confirmedPolicy ? (
              <p className="text-[11px] text-danger">
                {scheduleForm.formState.errors.confirmedPolicy.message}
              </p>
            ) : null}
          </div>
        </form>
      ) : null}

      {/* Footer Controls */}
      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
        >
          Back
        </Button>

        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          {step < 5 ? (
            <Button
              type="button"
              size="sm"
              disabled={
                (step === 2 && audience.eligibleContacts.length === 0) ||
                (step === 3 && !allVariablesFilled)
              }
              onClick={() => void handleNext()}
            >
              Continue
            </Button>
          ) : (
            <Button
              type="submit"
              form="campaign-schedule-form"
              size="sm"
              className="gap-1.5"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {scheduleMode === "now"
                ? "Launch Demo Campaign"
                : "Schedule Demo Campaign"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
