import {
  CampaignAudienceType,
  CampaignCategory,
  CampaignRecipientStatus,
  CampaignStatus,
  Prisma,
} from "@prisma/client";

import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveWabaTemplateCredentials } from "@/server/integrations/whatsapp";
import {
  enqueueIdempotentJob,
  isRedisConfigured,
  QUEUE_NAMES,
} from "@/server/queue";
import { recalculateCampaignAnalyticsAndState } from "@/server/queue/campaign-execution.service";
import { assertCanLaunchCampaign } from "@/features/billing/services/usage-enforcement.service";
import type { Campaign } from "@/types/crm";
import {
  createCampaignRecord,
  findAudienceCandidateContacts,
  findCampaignByIdForOrg,
  listCampaignRecipientsPaginated,
  listCampaignsPaginated,
  listGroupNamesByIds,
  updateDraftCampaignRecord,
  type CampaignFullRow,
} from "../repositories/campaign.repository";
import type {
  CreateCampaignInput,
  GetCampaignRecipientsQueryInput,
  GetCampaignsQueryInput,
  UpdateCampaignInput,
} from "../schemas/campaign.schema";
import {
  calculateCampaignAnalyticsMetrics,
  evaluateCampaignAudience,
  isTemplateCompatibleWithAccount,
  resolveRecipientTemplateParameters,
  validateScheduleDateTime,
} from "./campaign.helpers";
import type {
  AudiencePreviewResult,
  CampaignAnalyticsDTO,
  CampaignCategoryCode,
  CampaignDTO,
  CampaignRecipientDTO,
  CampaignRecipientStatusCode,
  CampaignRuntimeReadiness,
  CampaignStatusCode,
  CampaignValidationResult,
  PaginatedCampaignsResult,
} from "../types/campaign.types";

function formatShortDate(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

function mapStatusToUi(status: CampaignStatusCode): Campaign["status"] {
  switch (status) {
    case "PARTIALLY_FAILED":
      return "Partially Failed";
    case "DRAFT":
      return "Draft";
    case "SCHEDULED":
      return "Scheduled";
    case "QUEUED":
      return "Queued";
    case "PROCESSING":
      return "Processing";
    case "RUNNING":
      return "Running";
    case "PAUSED":
      return "Paused";
    case "COMPLETED":
      return "Completed";
    case "FAILED":
      return "Failed";
    case "CANCELLED":
      return "Cancelled";
  }
}

export function mapCampaignRowToDTO(row: CampaignFullRow): CampaignDTO {
  const sentCount = row.analytics?.sentCount ?? 0;
  const deliveredCount = row.analytics?.deliveredCount ?? 0;
  const readCount = row.analytics?.readCount ?? 0;
  const failedCount = row.analytics?.failedCount ?? 0;
  const skippedCount = row.analytics?.skippedCount ?? 0;
  const totalTargeted = row.analytics?.totalTargeted ?? row.recipients.length;

  const pendingCount = row.recipients.filter((r) => r.status === "PENDING").length;
  const queuedCount = row.recipients.filter((r) => r.status === "QUEUED").length;
  const processingCount = row.recipients.filter(
    (r) => r.status === "PROCESSING"
  ).length;

  const accountPhone =
    row.whatsappAccount?.phoneNumbers[0]?.displayPhoneNumber ?? null;
  const whatsappAccountLabel = row.whatsappAccount
    ? accountPhone
      ? `${row.whatsappAccount.businessName} (${accountPhone})`
      : row.whatsappAccount.businessName
    : null;

  return {
    id: row.id,
    organizationId: row.organizationId,
    whatsappAccountId: row.whatsappAccountId,
    whatsappAccountLabel,
    name: row.name,
    description: row.description ?? "",
    internalNotes: row.internalNotes ?? "",
    category: row.category as CampaignCategoryCode,
    templateId: row.templateId,
    templateName: row.template?.name ?? null,
    templateStatus: row.template?.status ?? null,
    status: row.status as CampaignStatusCode,
    audienceSummary:
      row.audienceSummary ?? `${totalTargeted} recipient(s)`,
    selectedContactIds: row.selectedContactIds,
    selectedGroupIds: row.selectedGroupIds,
    audienceFilters: (row.audienceFilters ?? {}) as CampaignDTO["audienceFilters"],
    variableMappings: row.variableMappings.map((vm) => ({
      variableKey: vm.variableKey,
      sourceField: vm.sourceField,
      defaultValue: vm.defaultValue,
    })),
    timezone: row.timezone,
    scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    pausedAt: row.pausedAt ? row.pausedAt.toISOString() : null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    analytics: calculateCampaignAnalyticsMetrics({
      totalTargeted,
      pendingCount,
      queuedCount,
      processingCount,
      sentCount,
      deliveredCount,
      readCount,
      failedCount,
      skippedCount,
    }),
    events: row.events.map((ev) => ({
      id: ev.id,
      title: ev.title,
      description: ev.description,
      timestamp: formatDateTime(ev.createdAt),
    })),
  };
}

export function mapCampaignDTOToUi(
  dto: CampaignDTO,
  recipients: CampaignFullRow["recipients"] = []
): Campaign {
  return {
    id: dto.id,
    name: dto.name,
    description: dto.description,
    category: (dto.category.charAt(0) +
      dto.category.slice(1).toLowerCase()) as Campaign["category"],
    internalNotes: dto.internalNotes,
    whatsappAccountId: dto.whatsappAccountId,
    audienceLabel: dto.audienceSummary,
    selectedContactIds: dto.selectedContactIds,
    selectedGroupIds: dto.selectedGroupIds,
    templateId: dto.templateId ?? "",
    variableMappings: Object.fromEntries(
      dto.variableMappings.map((vm) => [vm.variableKey, vm.sourceField])
    ),
    totalTargeted: dto.analytics.totalTargeted,
    eligibleCount: dto.analytics.totalTargeted,
    excludedOptOutCount: 0,
    invalidPhoneCount: 0,
    sent: dto.analytics.sentCount,
    delivered: dto.analytics.deliveredCount,
    read: dto.analytics.readCount,
    failed: dto.analytics.failedCount,
    status: mapStatusToUi(dto.status),
    scheduledAt: dto.scheduledAt ?? undefined,
    timezone: dto.timezone,
    createdAt: formatShortDate(new Date(dto.createdAt)),
    recipients: recipients.map((r) => ({
      id: r.id,
      contactId: r.contactId,
      name: r.contact.fullName,
      phone: r.phoneNumber,
      status: (r.status.charAt(0) +
        r.status.slice(1).toLowerCase()) as Campaign["recipients"][number]["status"],
      failureReason: r.errorMessage ?? undefined,
      updatedAt: formatDateTime(
        r.readAt ?? r.deliveredAt ?? r.sentAt ?? r.failedAt ?? r.skippedAt ?? r.updatedAt
      ),
    })),
    activities: dto.events,
  };
}

export async function getCampaignRuntimeReadiness(
  organizationId: string,
  whatsappAccountId?: string | null
): Promise<CampaignRuntimeReadiness> {
  const creds = await resolveWabaTemplateCredentials(
    organizationId,
    whatsappAccountId
  );
  const redisConfigured = isRedisConfigured();

  let reason: string | null = null;
  if (!creds.configured) {
    reason =
      creds.error ??
      "WhatsApp Cloud API credentials are not configured. You can save drafts now and launch after connecting a WhatsApp account.";
  } else if (!redisConfigured) {
    reason =
      "REDIS_URL is not configured. Configure Redis and run `npm run worker` to execute async campaign queues.";
  }

  return {
    metaConfigured: creds.configured,
    redisConfigured,
    canDispatch: creds.configured && redisConfigured,
    reason,
  };
}

export async function previewCampaignAudienceForSession(
  ctx: AuthSessionContext,
  input: {
    category: CampaignCategoryCode;
    selectedContactIds: string[];
    selectedGroupIds: string[];
    audienceFilters?: CampaignDTO["audienceFilters"];
  }
): Promise<AudiencePreviewResult> {
  const candidates = await findAudienceCandidateContacts({
    organizationId: ctx.organizationId,
    selectedContactIds: input.selectedContactIds,
    selectedGroupIds: input.selectedGroupIds,
    audienceFilters: input.audienceFilters,
  });

  const evaluated = evaluateCampaignAudience(candidates, input.category);

  return {
    totalMatched: evaluated.totalMatched,
    eligibleCount: evaluated.eligible.length,
    invalidPhoneCount: evaluated.invalidPhone.length,
    optedOutCount: evaluated.optedOut.length,
    missingConsentCount: evaluated.missingConsent.length,
    sampleRecipients: evaluated.eligible.slice(0, 10).map((c) => ({
      id: c.id,
      name: c.fullName,
      phone: c.normalizedPhoneNumber,
      company: c.company ?? undefined,
      city: c.city ?? undefined,
      country: c.country ?? undefined,
      email: c.email ?? undefined,
    })),
  };
}

export async function validateCampaignForSession(
  ctx: AuthSessionContext,
  input: {
    campaignId?: string;
    category?: CampaignCategoryCode;
    whatsappAccountId?: string | null;
    templateId?: string;
    selectedContactIds: string[];
    selectedGroupIds: string[];
    audienceFilters?: CampaignDTO["audienceFilters"];
    variableMappings: Record<string, string>;
    variableFallbacks: Record<string, string>;
    mode: "now" | "later" | "draft";
    scheduledAt?: string;
    timezone: string;
  }
): Promise<CampaignValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];

  let category = input.category ?? "PROMOTIONAL";
  let whatsappAccountId = input.whatsappAccountId ?? null;
  let templateId = input.templateId;
  let selectedContactIds = input.selectedContactIds;
  let selectedGroupIds = input.selectedGroupIds;
  let audienceFilters = input.audienceFilters;
  let variableMappings = input.variableMappings;
  let variableFallbacks = input.variableFallbacks;

  if (input.campaignId) {
    const existing = await findCampaignByIdForOrg(
      ctx.organizationId,
      input.campaignId
    );
    if (!existing) {
      return {
        valid: false,
        errors: ["Campaign not found in active workspace."],
        warnings: [],
        eligibleCount: 0,
        readiness: await getCampaignRuntimeReadiness(ctx.organizationId),
      };
    }
    category = existing.category as CampaignCategoryCode;
    whatsappAccountId = existing.whatsappAccountId;
    templateId = existing.templateId ?? undefined;
    selectedContactIds = existing.selectedContactIds;
    selectedGroupIds = existing.selectedGroupIds;
    audienceFilters = existing.audienceFilters as CampaignDTO["audienceFilters"];
    variableMappings = Object.fromEntries(
      existing.variableMappings.map((vm) => [vm.variableKey, vm.sourceField])
    );
    variableFallbacks = Object.fromEntries(
      existing.variableMappings
        .filter((vm) => vm.defaultValue)
        .map((vm) => [vm.variableKey, vm.defaultValue ?? ""])
    );
  }

  const readiness = await getCampaignRuntimeReadiness(
    ctx.organizationId,
    whatsappAccountId
  );

  if (input.mode !== "draft") {
    if (!readiness.metaConfigured) {
      errors.push(
        readiness.reason ??
          "WhatsApp Cloud API credentials are required before launching or scheduling campaigns."
      );
    }
    if (!readiness.redisConfigured) {
      errors.push(
        "Redis queue (REDIS_URL) is not configured for asynchronous campaign execution."
      );
    }
  } else if (!readiness.canDispatch && readiness.reason) {
    warnings.push(readiness.reason);
  }

  if (!templateId) {
    errors.push("Select an approved WhatsApp template.");
  } else {
    const template = await prisma.messageTemplate.findFirst({
      where: { id: templateId, organizationId: ctx.organizationId },
      include: { variables: true },
    });
    if (!template) {
      errors.push("Selected WhatsApp template was not found in this organization.");
    } else {
      if (template.status !== "APPROVED") {
        errors.push(
          `Template "${template.name}" is ${template.status}. Only APPROVED templates can be used in campaigns.`
        );
      }
      if (
        !isTemplateCompatibleWithAccount(
          template.whatsappAccountId,
          whatsappAccountId
        )
      ) {
        errors.push(
          `Template "${template.name}" belongs to a different WhatsApp Business Account.`
        );
      }
      for (const v of template.variables) {
        const cleanKey = v.key.replace(/[{}]/g, "");
        const hasMapping = Boolean(variableMappings[cleanKey]?.trim());
        const hasFallback = Boolean(
          variableFallbacks[cleanKey]?.trim() || v.sampleValue?.trim()
        );
        if (!hasMapping && !hasFallback) {
          errors.push(
            `Map a contact field or fallback value for template variable {{${cleanKey}}}.`
          );
        }
      }
    }
  }

  if (input.mode === "later") {
    if (!input.scheduledAt) {
      errors.push("Select a scheduled date and time.");
    } else {
      const schedCheck = validateScheduleDateTime(input.scheduledAt);
      if (!schedCheck.valid && schedCheck.error) {
        errors.push(schedCheck.error);
      }
    }
  }

  const candidates = await findAudienceCandidateContacts({
    organizationId: ctx.organizationId,
    selectedContactIds,
    selectedGroupIds,
    audienceFilters,
  });
  const evaluated = evaluateCampaignAudience(candidates, category);

  if (evaluated.eligible.length === 0) {
    errors.push(
      "No eligible recipients match the selected audience and WhatsApp consent requirements."
    );
  }
  if (evaluated.optedOut.length > 0) {
    warnings.push(
      `${evaluated.optedOut.length} opted-out contact(s) automatically excluded.`
    );
  }
  if (evaluated.missingConsent.length > 0) {
    warnings.push(
      `${evaluated.missingConsent.length} contact(s) without confirmed marketing opt-in consent excluded.`
    );
  }
  if (evaluated.invalidPhone.length > 0) {
    warnings.push(
      `${evaluated.invalidPhone.length} contact(s) with invalid E.164 phone numbers excluded.`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    eligibleCount: evaluated.eligible.length,
    readiness,
  };
}

function buildMappingArray(
  mappings: Record<string, string>,
  fallbacks: Record<string, string>
) {
  const keys = Array.from(
    new Set([...Object.keys(mappings), ...Object.keys(fallbacks)])
  ).sort((a, b) => Number(a) - Number(b));

  return keys.map((key) => ({
    variableKey: key,
    sourceField: mappings[key]?.trim() ?? "",
    defaultValue: fallbacks[key]?.trim() || null,
  }));
}

async function createRecipientSnapshotsForCampaign(params: {
  organizationId: string;
  category: CampaignCategoryCode;
  selectedContactIds: string[];
  selectedGroupIds: string[];
  audienceFilters?: CampaignDTO["audienceFilters"];
  templateVariableKeys: string[];
  mappings: Array<{
    variableKey: string;
    sourceField: string;
    defaultValue?: string | null;
  }>;
  status: CampaignRecipientStatus;
}) {
  const candidates = await findAudienceCandidateContacts({
    organizationId: params.organizationId,
    selectedContactIds: params.selectedContactIds,
    selectedGroupIds: params.selectedGroupIds,
    audienceFilters: params.audienceFilters,
  });

  const evaluated = evaluateCampaignAudience(candidates, params.category);

  const snapshots = evaluated.eligible.map((contact) => ({
    contactId: contact.id,
    phoneNumber: contact.normalizedPhoneNumber,
    templateVariables: resolveRecipientTemplateParameters(
      params.templateVariableKeys,
      params.mappings,
      contact
    ),
    status: params.status,
  }));

  return { evaluated, snapshots };
}

export async function createCampaignForSession(
  ctx: AuthSessionContext,
  input: CreateCampaignInput
): Promise<{ campaign: CampaignDTO; ui: Campaign }> {
  const template = await prisma.messageTemplate.findFirst({
    where: { id: input.templateId, organizationId: ctx.organizationId },
    include: { variables: true },
  });

  if (!template) {
    throw new Error("Selected WhatsApp template was not found.");
  }

  if (input.mode !== "draft" && template.status !== "APPROVED") {
    throw new Error(
      `Template "${template.name}" is ${template.status}. Campaigns require an APPROVED template.`
    );
  }

  const targetAccountId =
    input.whatsappAccountId ?? template.whatsappAccountId ?? null;
  if (
    !isTemplateCompatibleWithAccount(
      template.whatsappAccountId,
      targetAccountId
    )
  ) {
    throw new Error(
      `Template "${template.name}" is bound to a different WhatsApp account.`
    );
  }

  if (input.mode !== "draft") {
    const readiness = await getCampaignRuntimeReadiness(
      ctx.organizationId,
      targetAccountId
    );
    if (!readiness.canDispatch) {
      throw new Error(
        readiness.reason ??
          "Meta Cloud API credentials and Redis queue are required before launching or scheduling."
      );
    }
  }

  let scheduledDate: Date | null = null;
  if (input.mode === "later") {
    if (!input.scheduledAt) {
      throw new Error("Scheduled date and time are required.");
    }
    const sched = validateScheduleDateTime(input.scheduledAt);
    if (!sched.valid || !sched.date) {
      throw new Error(sched.error ?? "Invalid schedule timestamp.");
    }
    scheduledDate = sched.date;
  }

  const mappingArray = buildMappingArray(
    input.variableMappings ?? {},
    input.variableFallbacks ?? {}
  );
  const templateVarKeys = template.variables.map((v) => v.key);

  const initialRecipientStatus: CampaignRecipientStatus =
    input.mode === "now" ? "QUEUED" : "PENDING";

  const { evaluated, snapshots } = await createRecipientSnapshotsForCampaign({
    organizationId: ctx.organizationId,
    category: input.category as CampaignCategoryCode,
    selectedContactIds: input.selectedContactIds,
    selectedGroupIds: input.selectedGroupIds,
    audienceFilters: input.audienceFilters,
    templateVariableKeys: templateVarKeys,
    mappings: mappingArray,
    status: initialRecipientStatus,
  });

  if (input.mode !== "draft" && snapshots.length === 0) {
    throw new Error(
      "Cannot launch campaign without at least one eligible opted-in recipient."
    );
  }

  const groupNames = await listGroupNamesByIds(
    ctx.organizationId,
    input.selectedGroupIds
  );
  const audienceSummary =
    groupNames.length > 0
      ? `${groupNames.join(", ")} (${evaluated.eligible.length} eligible)`
      : `${evaluated.eligible.length} eligible contact(s)`;

  const audienceType: CampaignAudienceType =
    input.selectedGroupIds.length > 0 && input.selectedContactIds.length > 0
      ? "COMBINED"
      : input.selectedGroupIds.length > 0
        ? "GROUPS"
        : "CONTACTS";

  const campaignStatus: CampaignStatus =
    input.mode === "later"
      ? "SCHEDULED"
      : input.mode === "now"
        ? "QUEUED"
        : "DRAFT";

  const createdRow = await createCampaignRecord({
    organizationId: ctx.organizationId,
    createdById: ctx.userId,
    whatsappAccountId: targetAccountId,
    templateId: template.id,
    name: input.name.trim(),
    description: input.description.trim(),
    internalNotes: input.internalNotes?.trim() || null,
    category: input.category as CampaignCategory,
    audienceType,
    audienceSummary,
    selectedContactIds: input.selectedContactIds,
    selectedGroupIds: input.selectedGroupIds,
    audienceFilters: input.audienceFilters ?? {},
    timezone: input.timezone,
    scheduledAt: scheduledDate,
    status: campaignStatus,
    variableMappings: mappingArray,
    recipientSnapshots: snapshots,
    initialEvent: {
      title:
        campaignStatus === "DRAFT"
          ? "Campaign saved as draft"
          : campaignStatus === "SCHEDULED"
            ? "Campaign scheduled for dispatch"
            : "Campaign queued for async delivery",
      description:
        campaignStatus === "SCHEDULED" && scheduledDate
          ? `${snapshots.length} eligible recipient(s) snapshotted · Scheduled ${scheduledDate.toISOString()} (${input.timezone}).`
          : `${snapshots.length} eligible recipient(s) snapshotted.`,
    },
  });

  if (campaignStatus === "QUEUED") {
    await enqueueIdempotentJob(
      QUEUE_NAMES.CAMPAIGNS,
      "launch-campaign",
      { campaignId: createdRow.id, organizationId: ctx.organizationId },
      `cmp-launch:${createdRow.id}:v1`
    );
  } else if (campaignStatus === "SCHEDULED" && scheduledDate) {
    const delayMs = Math.max(0, scheduledDate.getTime() - Date.now());
    await enqueueIdempotentJob(
      QUEUE_NAMES.CAMPAIGNS,
      "launch-scheduled-campaign",
      { campaignId: createdRow.id, organizationId: ctx.organizationId },
      `cmp-sched:${createdRow.id}:${scheduledDate.getTime()}`,
      { delay: delayMs }
    );
  }

  await recordActivityLog(ctx, {
    module: "Campaigns",
    category: "Campaigns",
    action: "CREATED",
    entityType: "Campaign",
    entityId: createdRow.id,
    affectedResource: createdRow.name,
    description: `Created campaign "${createdRow.name}" (${createdRow.status})`,
  });

  const dto = mapCampaignRowToDTO(createdRow);
  return {
    campaign: dto,
    ui: mapCampaignDTOToUi(dto, createdRow.recipients),
  };
}

export async function updateCampaignForSession(
  ctx: AuthSessionContext,
  input: UpdateCampaignInput
): Promise<{ campaign: CampaignDTO; ui: Campaign }> {
  const existing = await findCampaignByIdForOrg(
    ctx.organizationId,
    input.campaignId
  );
  if (!existing) {
    throw new Error("Campaign not found in active workspace.");
  }
  if (existing.status !== "DRAFT" && existing.status !== "SCHEDULED") {
    throw new Error(
      `Only DRAFT or SCHEDULED campaigns can be edited (current status: ${existing.status}).`
    );
  }

  const nextTemplateId = input.templateId ?? existing.templateId;
  const nextAccountId =
    input.whatsappAccountId !== undefined
      ? input.whatsappAccountId
      : existing.whatsappAccountId;

  if (nextTemplateId) {
    const tpl = await prisma.messageTemplate.findFirst({
      where: { id: nextTemplateId, organizationId: ctx.organizationId },
      select: { id: true, name: true, whatsappAccountId: true },
    });
    if (!tpl) {
      throw new Error("Selected template not found in active workspace.");
    }
    if (!isTemplateCompatibleWithAccount(tpl.whatsappAccountId, nextAccountId)) {
      throw new Error(
        `Template "${tpl.name}" is bound to a different WhatsApp account.`
      );
    }
  }

  const nextContactIds = input.selectedContactIds ?? existing.selectedContactIds;
  const nextGroupIds = input.selectedGroupIds ?? existing.selectedGroupIds;
  const nextCategory = (input.category ?? existing.category) as CampaignCategoryCode;
  const nextFilters =
    input.audienceFilters ??
    (existing.audienceFilters as CampaignDTO["audienceFilters"]);

  const candidates = await findAudienceCandidateContacts({
    organizationId: ctx.organizationId,
    selectedContactIds: nextContactIds,
    selectedGroupIds: nextGroupIds,
    audienceFilters: nextFilters,
  });
  const evaluated = evaluateCampaignAudience(candidates, nextCategory);
  const groupNames = await listGroupNamesByIds(
    ctx.organizationId,
    nextGroupIds
  );
  const audienceSummary =
    groupNames.length > 0
      ? `${groupNames.join(", ")} (${evaluated.eligible.length} eligible)`
      : `${evaluated.eligible.length} eligible contact(s)`;

  const audienceType: CampaignAudienceType =
    nextGroupIds.length > 0 && nextContactIds.length > 0
      ? "COMBINED"
      : nextGroupIds.length > 0
        ? "GROUPS"
        : "CONTACTS";

  const mappingArray =
    input.variableMappings || input.variableFallbacks
      ? buildMappingArray(
          input.variableMappings ?? {},
          input.variableFallbacks ?? {}
        )
      : undefined;

  let nextScheduledAt: Date | null | undefined;
  if (input.scheduledAt !== undefined) {
    if (input.scheduledAt === null) {
      nextScheduledAt = null;
    } else {
      const check = validateScheduleDateTime(input.scheduledAt);
      if (!check.valid || !check.date) {
        throw new Error(check.error ?? "Invalid schedule timestamp.");
      }
      nextScheduledAt = check.date;
    }
  }

  const updated = await updateDraftCampaignRecord({
    campaignId: existing.id,
    whatsappAccountId: nextAccountId,
    templateId: nextTemplateId ?? undefined,
    name: input.name,
    description: input.description,
    internalNotes: input.internalNotes,
    category: input.category as CampaignCategory | undefined,
    audienceType,
    audienceSummary,
    selectedContactIds: nextContactIds,
    selectedGroupIds: nextGroupIds,
    audienceFilters: nextFilters,
    timezone: input.timezone,
    scheduledAt: nextScheduledAt,
    variableMappings: mappingArray,
  });

  await recordActivityLog(ctx, {
    module: "Campaigns",
    category: "Campaigns",
    action: "UPDATED",
    entityType: "Campaign",
    entityId: updated.id,
    affectedResource: updated.name,
    description: `Updated campaign "${updated.name}"`,
  });

  const dto = mapCampaignRowToDTO(updated);
  return {
    campaign: dto,
    ui: mapCampaignDTOToUi(dto, updated.recipients),
  };
}

export async function deleteCampaignForSession(
  ctx: AuthSessionContext,
  campaignId: string
): Promise<{ deleted: true }> {
  const existing = await findCampaignByIdForOrg(ctx.organizationId, campaignId);
  if (!existing) {
    throw new Error("Campaign not found in active workspace.");
  }
  if (existing.status !== "DRAFT" && existing.status !== "CANCELLED") {
    throw new Error(
      `Only DRAFT or CANCELLED campaigns can be deleted (current status: ${existing.status}).`
    );
  }

  await prisma.campaign.deleteMany({
    where: { id: campaignId, organizationId: ctx.organizationId },
  });

  await recordActivityLog(ctx, {
    module: "Campaigns",
    category: "Campaigns",
    action: "DELETED",
    entityType: "Campaign",
    entityId: campaignId,
    affectedResource: existing.name,
    description: `Deleted campaign "${existing.name}"`,
  });

  return { deleted: true };
}

export async function duplicateCampaignForSession(
  ctx: AuthSessionContext,
  campaignId: string
): Promise<{ campaign: CampaignDTO; ui: Campaign }> {
  const source = await findCampaignByIdForOrg(ctx.organizationId, campaignId);
  if (!source) {
    throw new Error("Source campaign not found in active workspace.");
  }
  if (!source.templateId) {
    throw new Error("Cannot duplicate campaign without a template reference.");
  }

  const createdRow = await createCampaignRecord({
    organizationId: ctx.organizationId,
    createdById: ctx.userId,
    whatsappAccountId: source.whatsappAccountId,
    templateId: source.templateId,
    name: `${source.name.slice(0, 70)} (Copy)`,
    description: source.description ?? "",
    internalNotes: source.internalNotes,
    category: source.category,
    audienceType: source.audienceType,
    audienceSummary: source.audienceSummary ?? "0 eligible recipient(s)",
    selectedContactIds: source.selectedContactIds,
    selectedGroupIds: source.selectedGroupIds,
    audienceFilters: (source.audienceFilters ??
      {}) as CampaignDTO["audienceFilters"],
    timezone: source.timezone,
    scheduledAt: null,
    status: "DRAFT",
    variableMappings: source.variableMappings.map((vm) => ({
      variableKey: vm.variableKey,
      sourceField: vm.sourceField,
      defaultValue: vm.defaultValue,
    })),
    recipientSnapshots: [],
    initialEvent: {
      title: "Campaign duplicated",
      description: `Duplicated from "${source.name}" as DRAFT.`,
    },
  });

  await recordActivityLog(ctx, {
    module: "Campaigns",
    category: "Campaigns",
    action: "CREATED",
    entityType: "Campaign",
    entityId: createdRow.id,
    affectedResource: createdRow.name,
    description: `Duplicated campaign "${source.name}" as "${createdRow.name}"`,
  });

  const dto = mapCampaignRowToDTO(createdRow);
  return {
    campaign: dto,
    ui: mapCampaignDTOToUi(dto, createdRow.recipients),
  };
}

export async function getCampaignsForSession(
  ctx: AuthSessionContext,
  filters: GetCampaignsQueryInput
): Promise<PaginatedCampaignsResult> {
  const [{ rows, totalCount, kpis }, readiness] = await Promise.all([
    listCampaignsPaginated(ctx.organizationId, filters),
    getCampaignRuntimeReadiness(ctx.organizationId),
  ]);

  const items = rows.map(mapCampaignRowToDTO);
  const uiItems = rows.map((row, idx) =>
    mapCampaignDTOToUi(items[idx], row.recipients)
  );
  const totalPages = Math.max(1, Math.ceil(totalCount / filters.pageSize));

  return {
    items,
    uiItems,
    page: filters.page,
    pageSize: filters.pageSize,
    totalCount,
    totalPages,
    kpis,
    readiness,
  };
}

export async function getCampaignByIdForSession(
  ctx: AuthSessionContext,
  campaignId: string
): Promise<{
  campaign: CampaignDTO;
  ui: Campaign;
  readiness: CampaignRuntimeReadiness;
}> {
  const row = await findCampaignByIdForOrg(ctx.organizationId, campaignId);
  if (!row) {
    throw new Error("Campaign not found in active workspace.");
  }
  const campaign = mapCampaignRowToDTO(row);
  const readiness = await getCampaignRuntimeReadiness(
    ctx.organizationId,
    row.whatsappAccountId
  );
  return {
    campaign,
    ui: mapCampaignDTOToUi(campaign, row.recipients),
    readiness,
  };
}

async function prepareAndSnapshotCampaignLaunch(
  ctx: AuthSessionContext,
  campaignId: string
) {
  const campaign = await findCampaignByIdForOrg(ctx.organizationId, campaignId);
  if (!campaign) {
    throw new Error("Campaign not found in active workspace.");
  }

  const readiness = await getCampaignRuntimeReadiness(
    ctx.organizationId,
    campaign.whatsappAccountId
  );
  if (!readiness.canDispatch) {
    throw new Error(
      readiness.reason ??
        "Meta Cloud API credentials and Redis queue are required before sending."
    );
  }

  if (!campaign.template) {
    throw new Error("Campaign is missing a WhatsApp template.");
  }
  if (campaign.template.status !== "APPROVED") {
    throw new Error(
      `Template "${campaign.template.name}" must be APPROVED by Meta before launching.`
    );
  }
  if (
    !isTemplateCompatibleWithAccount(
      campaign.template.whatsappAccountId,
      campaign.whatsappAccountId
    )
  ) {
    throw new Error("Selected template does not match the campaign WhatsApp account.");
  }

  const existingCount = await prisma.campaignRecipient.count({
    where: { campaignId: campaign.id },
  });

  if (existingCount === 0) {
    const templateVarKeys = campaign.template.variables.map((v) => v.key);
    const { snapshots } = await createRecipientSnapshotsForCampaign({
      organizationId: ctx.organizationId,
      category: campaign.category as CampaignCategoryCode,
      selectedContactIds: campaign.selectedContactIds,
      selectedGroupIds: campaign.selectedGroupIds,
      audienceFilters: campaign.audienceFilters as CampaignDTO["audienceFilters"],
      templateVariableKeys: templateVarKeys,
      mappings: campaign.variableMappings.map((vm) => ({
        variableKey: vm.variableKey,
        sourceField: vm.sourceField,
        defaultValue: vm.defaultValue,
      })),
      status: "QUEUED",
    });

    if (snapshots.length === 0) {
      throw new Error(
        "No eligible opted-in recipients match the campaign audience."
      );
    }

    await prisma.$transaction([
      prisma.campaignRecipient.createMany({
        data: snapshots.map((rec) => ({
          campaignId: campaign.id,
          contactId: rec.contactId,
          phoneNumber: rec.phoneNumber,
          templateVariables:
            rec.templateVariables as unknown as Prisma.InputJsonValue,
          status: "QUEUED",
        })),
        skipDuplicates: true,
      }),
      prisma.campaignAnalytics.upsert({
        where: { campaignId: campaign.id },
        create: {
          campaignId: campaign.id,
          totalTargeted: snapshots.length,
        },
        update: {
          totalTargeted: snapshots.length,
        },
      }),
    ]);
  }

  return campaign;
}

export async function startCampaignForSession(
  ctx: AuthSessionContext,
  campaignId: string
): Promise<{ status: CampaignStatusCode }> {
  const campaign = await prepareAndSnapshotCampaignLaunch(ctx, campaignId);

  if (
    campaign.status !== "DRAFT" &&
    campaign.status !== "SCHEDULED" &&
    campaign.status !== "PAUSED"
  ) {
    throw new Error(
      `Cannot start campaign from status ${campaign.status}.`
    );
  }

  const pendingOrQueuedCount = await prisma.campaignRecipient.count({
    where: { campaignId: campaign.id, status: { in: ["PENDING", "QUEUED"] } },
  });
  await assertCanLaunchCampaign(ctx.organizationId, pendingOrQueuedCount);

  await prisma.$transaction([
    prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        status: "QUEUED",
        startedAt: campaign.startedAt ?? new Date(),
        pausedAt: null,
      },
    }),
    prisma.campaignRecipient.updateMany({
      where: { campaignId: campaign.id, status: "PENDING" },
      data: { status: "QUEUED" },
    }),
    prisma.campaignEvent.create({
      data: {
        campaignId: campaign.id,
        title: "Campaign launched",
        description: `Queued for asynchronous BullMQ delivery by ${ctx.userName}.`,
      },
    }),
  ]);

  await enqueueIdempotentJob(
    QUEUE_NAMES.CAMPAIGNS,
    "launch-campaign",
    { campaignId: campaign.id, organizationId: ctx.organizationId },
    `cmp-launch:${campaign.id}:${Date.now()}`
  );

  await recordActivityLog(ctx, {
    module: "Campaigns",
    category: "Campaigns",
    action: "UPDATED",
    entityType: "Campaign",
    entityId: campaign.id,
    affectedResource: campaign.name,
    description: `Started campaign "${campaign.name}"`,
  });

  return { status: "QUEUED" };
}

export async function scheduleCampaignForSession(
  ctx: AuthSessionContext,
  params: { campaignId: string; scheduledAt: string; timezone: string }
): Promise<{ status: CampaignStatusCode; scheduledAt: string }> {
  const sched = validateScheduleDateTime(params.scheduledAt);
  if (!sched.valid || !sched.date) {
    throw new Error(sched.error ?? "Invalid schedule timestamp.");
  }

  const campaign = await prepareAndSnapshotCampaignLaunch(
    ctx,
    params.campaignId
  );

  if (campaign.status !== "DRAFT" && campaign.status !== "SCHEDULED") {
    throw new Error(
      `Only DRAFT or SCHEDULED campaigns can be scheduled (current status: ${campaign.status}).`
    );
  }

  const pendingOrQueuedCount = await prisma.campaignRecipient.count({
    where: { campaignId: campaign.id, status: { in: ["PENDING", "QUEUED"] } },
  });
  await assertCanLaunchCampaign(ctx.organizationId, pendingOrQueuedCount);

  await prisma.$transaction([
    prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        status: "SCHEDULED",
        scheduledAt: sched.date,
        timezone: params.timezone,
      },
    }),
    prisma.campaignEvent.create({
      data: {
        campaignId: campaign.id,
        title: "Campaign scheduled",
        description: `Scheduled for ${sched.date.toISOString()} (${params.timezone}).`,
      },
    }),
  ]);

  const delayMs = Math.max(0, sched.date.getTime() - Date.now());
  await enqueueIdempotentJob(
    QUEUE_NAMES.CAMPAIGNS,
    "launch-scheduled-campaign",
    { campaignId: campaign.id, organizationId: ctx.organizationId },
    `cmp-sched:${campaign.id}:${sched.date.getTime()}`,
    { delay: delayMs }
  );

  await recordActivityLog(ctx, {
    module: "Campaigns",
    category: "Campaigns",
    action: "UPDATED",
    entityType: "Campaign",
    entityId: campaign.id,
    affectedResource: campaign.name,
    description: `Scheduled campaign "${campaign.name}" for ${sched.date.toISOString()}`,
  });

  return { status: "SCHEDULED", scheduledAt: sched.date.toISOString() };
}

export async function pauseCampaignForSession(
  ctx: AuthSessionContext,
  campaignId: string
): Promise<{ status: CampaignStatusCode }> {
  const campaign = await findCampaignByIdForOrg(ctx.organizationId, campaignId);
  if (!campaign) {
    throw new Error("Campaign not found in active workspace.");
  }

  if (
    campaign.status !== "QUEUED" &&
    campaign.status !== "PROCESSING" &&
    campaign.status !== "RUNNING" &&
    campaign.status !== "SCHEDULED"
  ) {
    throw new Error(
      `Cannot pause campaign in status ${campaign.status}.`
    );
  }

  await prisma.$transaction([
    prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: "PAUSED", pausedAt: new Date() },
    }),
    prisma.campaignEvent.create({
      data: {
        campaignId: campaign.id,
        title: "Campaign paused",
        description: `Paused remaining queued recipients by ${ctx.userName}.`,
      },
    }),
  ]);

  await recordActivityLog(ctx, {
    module: "Campaigns",
    category: "Campaigns",
    action: "UPDATED",
    entityType: "Campaign",
    entityId: campaign.id,
    affectedResource: campaign.name,
    description: `Paused campaign "${campaign.name}"`,
  });

  return { status: "PAUSED" };
}

export async function resumeCampaignForSession(
  ctx: AuthSessionContext,
  campaignId: string
): Promise<{ status: CampaignStatusCode }> {
  const campaign = await findCampaignByIdForOrg(ctx.organizationId, campaignId);
  if (!campaign) {
    throw new Error("Campaign not found in active workspace.");
  }

  if (campaign.status !== "PAUSED") {
    throw new Error("Only PAUSED campaigns can be resumed.");
  }

  const readiness = await getCampaignRuntimeReadiness(
    ctx.organizationId,
    campaign.whatsappAccountId
  );
  if (!readiness.canDispatch) {
    throw new Error(
      readiness.reason ??
        "Meta Cloud API credentials and Redis queue are required before resuming."
    );
  }

  await prisma.$transaction([
    prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: "QUEUED", pausedAt: null },
    }),
    prisma.campaignEvent.create({
      data: {
        campaignId: campaign.id,
        title: "Campaign resumed",
        description: `Re-queued remaining recipients for dispatch by ${ctx.userName}.`,
      },
    }),
  ]);

  await enqueueIdempotentJob(
    QUEUE_NAMES.CAMPAIGNS,
    "resume-campaign",
    { campaignId: campaign.id, organizationId: ctx.organizationId },
    `cmp-resume:${campaign.id}:${Date.now()}`
  );

  await recordActivityLog(ctx, {
    module: "Campaigns",
    category: "Campaigns",
    action: "UPDATED",
    entityType: "Campaign",
    entityId: campaign.id,
    affectedResource: campaign.name,
    description: `Resumed campaign "${campaign.name}"`,
  });

  return { status: "QUEUED" };
}

export async function cancelCampaignForSession(
  ctx: AuthSessionContext,
  campaignId: string
): Promise<{ status: CampaignStatusCode; skippedCount: number }> {
  const campaign = await findCampaignByIdForOrg(ctx.organizationId, campaignId);
  if (!campaign) {
    throw new Error("Campaign not found in active workspace.");
  }

  if (campaign.status === "COMPLETED" || campaign.status === "CANCELLED") {
    throw new Error(`Campaign is already ${campaign.status}.`);
  }

  const now = new Date();
  const [, skippedResult] = await prisma.$transaction([
    prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: "CANCELLED", cancelledAt: now },
    }),
    prisma.campaignRecipient.updateMany({
      where: {
        campaignId: campaign.id,
        status: { in: ["PENDING", "QUEUED"] },
        metaMessageId: null,
      },
      data: {
        status: "SKIPPED",
        skippedAt: now,
        errorCode: "CAMPAIGN_CANCELLED",
        errorMessage: "Campaign cancelled prior to dispatch.",
      },
    }),
    prisma.campaignEvent.create({
      data: {
        campaignId: campaign.id,
        title: "Campaign cancelled",
        description: `Cancelled by ${ctx.userName}; pending dispatches marked skipped.`,
      },
    }),
  ]);

  await recalculateCampaignAnalyticsAndState(campaign.id);

  await recordActivityLog(ctx, {
    module: "Campaigns",
    category: "Campaigns",
    action: "UPDATED",
    entityType: "Campaign",
    entityId: campaign.id,
    affectedResource: campaign.name,
    description: `Cancelled campaign "${campaign.name}"`,
  });

  return { status: "CANCELLED", skippedCount: skippedResult.count };
}

export async function getCampaignRecipientsForSession(
  ctx: AuthSessionContext,
  filters: GetCampaignRecipientsQueryInput
): Promise<{
  items: CampaignRecipientDTO[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}> {
  const res = await listCampaignRecipientsPaginated(ctx.organizationId, filters);
  if (!res) {
    throw new Error("Campaign not found in active workspace.");
  }

  const items: CampaignRecipientDTO[] = res.rows.map((r) => ({
    id: r.id,
    campaignId: r.campaignId,
    contactId: r.contactId,
    name: r.contact.fullName,
    phone: r.phoneNumber,
    status: r.status as CampaignRecipientStatusCode,
    templateVariables: Array.isArray(r.templateVariables)
      ? (r.templateVariables as unknown[]).map((v) => String(v ?? ""))
      : [],
    metaMessageId: r.metaMessageId,
    errorCode: r.errorCode,
    errorMessage: r.errorMessage,
    attemptCount: r.attemptCount,
    sentAt: r.sentAt ? r.sentAt.toISOString() : null,
    deliveredAt: r.deliveredAt ? r.deliveredAt.toISOString() : null,
    readAt: r.readAt ? r.readAt.toISOString() : null,
    failedAt: r.failedAt ? r.failedAt.toISOString() : null,
    skippedAt: r.skippedAt ? r.skippedAt.toISOString() : null,
    updatedAt: r.updatedAt.toISOString(),
  }));

  return {
    items,
    page: filters.page,
    pageSize: filters.pageSize,
    totalCount: res.totalCount,
    totalPages: Math.max(1, Math.ceil(res.totalCount / filters.pageSize)),
  };
}

export async function getCampaignAnalyticsForSession(
  ctx: AuthSessionContext,
  campaignId: string
): Promise<CampaignAnalyticsDTO> {
  const existing = await findCampaignByIdForOrg(ctx.organizationId, campaignId);
  if (!existing) {
    throw new Error("Campaign not found in active workspace.");
  }

  const counts = await recalculateCampaignAnalyticsAndState(campaignId);
  return calculateCampaignAnalyticsMetrics(counts);
}
