import {
  TemplateCategory,
  TemplateHeaderType,
  TemplateStatus,
} from "@prisma/client";

import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import { dispatchConnectFlowEvent } from "@/features/api-webhooks/services/webhook-dispatcher.service";
import {
  buildMetaTemplatePayload,
  createMetaTemplateForAccount,
  deleteMetaTemplateForAccount,
  getWhatsAppEnvStatus,
  resolveWabaTemplateCredentials,
  syncMetaTemplatesForAccount,
} from "@/server/integrations/whatsapp";
import type { ManagedTemplate } from "@/types/modules";
import { TEMPLATE_CATEGORIES } from "../constants/template.constants";
import {
  countTemplatesByCategory,
  createTemplateRecord,
  deleteTemplateRecord,
  findTemplateByIdForOrg,
  findTemplateByNameLanguage,
  listExistingTemplateNames,
  listTemplatesPaginated,
  markTemplateSubmittedToMeta,
  updateTemplateRecord,
  type TemplateFullRow,
} from "../repositories/template.repository";
import type {
  CreateTemplateInput,
  GetTemplatesQueryInput,
  UpdateTemplateInput,
} from "../schemas/template.schema";
import { extractTemplateVariables } from "./template.client.service";
import {
  normalizeButtonToUi,
  normalizeStatusToUi,
  type PaginatedTemplatesResult,
  type TemplateButtonDTO,
  type TemplateCategoryCode,
  type TemplateCategoryInfo,
  type TemplateDTO,
  type TemplateHeaderTypeCode,
  type TemplateMetaEnvironmentInfo,
  type TemplateStatusCode,
} from "../types/template.types";

function formatShortDate(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

function getCategoryEstimatedCostUsd(category: TemplateCategoryCode): number {
  const match = TEMPLATE_CATEGORIES.find((c) => c.code === category);
  return match?.estimatedCostUsd ?? 0.012;
}

function parseButtonsJson(raw: unknown): TemplateButtonDTO[] {
  if (!Array.isArray(raw)) return [];
  const normalized: TemplateButtonDTO[] = [];
  raw.forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const obj = item as Record<string, unknown>;
    const rawType = String(obj.type ?? "QUICK_REPLY").toUpperCase();
    const type: TemplateButtonDTO["type"] =
      rawType === "URL"
        ? "URL"
        : rawType === "PHONE" || rawType === "PHONE_NUMBER"
          ? "PHONE_NUMBER"
          : "QUICK_REPLY";
    normalized.push({
      id: typeof obj.id === "string" && obj.id ? obj.id : `btn-${idx + 1}`,
      type,
      label: typeof obj.label === "string" ? obj.label : "Button",
      value: typeof obj.value === "string" ? obj.value : undefined,
    });
  });
  return normalized;
}

export function mapPrismaTemplateToDTO(row: TemplateFullRow): TemplateDTO {
  const buttons = parseButtonsJson(row.buttons);
  const variables = row.variables
    .map((v) => ({
      key: v.key.replace(/[{}]/g, ""),
      sampleValue: v.sampleValue ?? "",
    }))
    .sort((a, b) => Number(a.key) - Number(b.key));

  const sampleValues = Object.fromEntries(
    variables.map((v) => [v.key, v.sampleValue])
  );

  const totalSent = row.analytics.reduce((sum, a) => sum + a.sentCount, 0);
  const totalDelivered = row.analytics.reduce(
    (sum, a) => sum + a.deliveredCount,
    0
  );
  const totalRead = row.analytics.reduce((sum, a) => sum + a.readCount, 0);

  return {
    id: row.id,
    organizationId: row.organizationId,
    whatsappAccountId: row.whatsappAccountId,
    metaTemplateId: row.metaTemplateId,
    name: row.name,
    category: row.category as TemplateCategoryCode,
    language: row.language,
    headerType: row.headerType as TemplateHeaderTypeCode,
    headerContent: row.headerContent,
    body: row.body,
    footer: row.footer,
    buttons,
    variables,
    sampleValues,
    status: row.status as TemplateStatusCode,
    metaApprovalStatus: (row.metaApprovalStatus ?? null) as TemplateStatusCode | null,
    rejectionReason: row.rejectionReason,
    estimatedCostPerMessageUsd: Number(row.estimatedCostPerMessage),
    sentCount: totalSent,
    deliveredCount: totalDelivered,
    readCount: totalRead,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapTemplateDTOToManagedTemplate(
  dto: TemplateDTO
): ManagedTemplate {
  return {
    id: dto.id,
    name: dto.name,
    category:
      dto.category === "MARKETING"
        ? "Marketing"
        : dto.category === "AUTHENTICATION"
          ? "Authentication"
          : "Utility",
    language: dto.language,
    headerType: dto.headerType.toLowerCase() as ManagedTemplate["headerType"],
    headerText: dto.headerContent ?? undefined,
    body: dto.body,
    footer: dto.footer ?? undefined,
    ctaLabel: dto.buttons[0]?.label,
    variables: dto.variables.map((v) => v.key),
    estimatedCostPerMessageUsd: dto.estimatedCostPerMessageUsd,
    status: normalizeStatusToUi(dto.status),
    metaTemplateId: dto.metaTemplateId,
    whatsappAccountId: dto.whatsappAccountId,
    rejectionReason: dto.rejectionReason,
    createdAt: formatShortDate(new Date(dto.createdAt)),
    updatedAt: formatShortDate(new Date(dto.updatedAt)),
    approvalNote:
      dto.rejectionReason ||
      (dto.metaTemplateId
        ? `Synced with Meta Cloud API (ID: ${dto.metaTemplateId})`
        : dto.status === "DRAFT"
          ? "Local draft — submit to Meta Cloud API when ready."
          : dto.status === "PENDING"
            ? "Submitted to Meta Cloud API — awaiting review."
            : ""),
    sampleValues: dto.sampleValues,
    buttons: dto.buttons.map(normalizeButtonToUi),
    sentCount: dto.sentCount,
    deliveredCount: dto.deliveredCount,
    readCount: dto.readCount,
  };
}

export async function getTemplateEnvironmentInfo(
  organizationId: string
): Promise<TemplateMetaEnvironmentInfo> {
  const envStatus = getWhatsAppEnvStatus();
  const creds = await resolveWabaTemplateCredentials(organizationId);
  return {
    isConfigured: creds.configured,
    hasAccessToken: Boolean(creds.accessToken) || envStatus.hasAccessToken,
    hasWabaAccount: Boolean(creds.wabaId) || envStatus.hasBusinessAccountId,
    apiVersionValid: envStatus.apiVersionValid,
    missingVariables: envStatus.missingVariables,
    reason: creds.configured ? null : creds.error ?? null,
  };
}

export async function getTemplatesForSession(
  ctx: AuthSessionContext,
  filters: GetTemplatesQueryInput
): Promise<PaginatedTemplatesResult> {
  const [{ rows, totalCount, statusCounts }, environment] = await Promise.all([
    listTemplatesPaginated(ctx.organizationId, filters),
    getTemplateEnvironmentInfo(ctx.organizationId),
  ]);

  const items = rows.map(mapPrismaTemplateToDTO);
  const totalPages = Math.max(1, Math.ceil(totalCount / filters.pageSize));

  return {
    items,
    managedItems: items.map(mapTemplateDTOToManagedTemplate),
    page: filters.page,
    pageSize: filters.pageSize,
    totalCount,
    totalPages,
    statusCounts,
    environment,
  };
}

export async function getTemplateByIdForSession(
  ctx: AuthSessionContext,
  id: string
): Promise<{ template: TemplateDTO; managed: ManagedTemplate }> {
  const row = await findTemplateByIdForOrg(ctx.organizationId, id);
  if (!row) {
    throw new Error("Template not found in active workspace.");
  }
  const template = mapPrismaTemplateToDTO(row);
  return {
    template,
    managed: mapTemplateDTOToManagedTemplate(template),
  };
}

function buildVariablesList(
  body: string,
  sampleValues: Record<string, string>
): Array<{ key: string; sampleValue: string }> {
  const keys = extractTemplateVariables(body);
  return keys.map((key) => ({
    key,
    sampleValue:
      sampleValues[key]?.trim() ?? sampleValues[`{{${key}}}`]?.trim() ?? "",
  }));
}

function normalizeButtonsForStorage(
  buttons: CreateTemplateInput["buttons"]
): TemplateButtonDTO[] {
  return (buttons ?? []).map((b, idx) => ({
    id: b.id ?? `btn-${idx + 1}`,
    type: b.type,
    label: b.label.trim(),
    value: b.value?.trim() || undefined,
  }));
}

export async function createTemplateForSession(
  ctx: AuthSessionContext,
  input: CreateTemplateInput
): Promise<{
  template: TemplateDTO;
  managed: ManagedTemplate;
  submissionNote?: string;
}> {
  const duplicate = await findTemplateByNameLanguage(
    ctx.organizationId,
    input.name,
    input.language
  );
  if (duplicate) {
    throw new Error(
      `A template named "${input.name}" already exists for ${input.language}.`
    );
  }

  const variables = buildVariablesList(input.body, input.sampleValues ?? {});
  const buttons = normalizeButtonsForStorage(input.buttons ?? []);
  const estimatedCost = getCategoryEstimatedCostUsd(
    input.category as TemplateCategoryCode
  );

  const createdRow = await createTemplateRecord({
    organizationId: ctx.organizationId,
    whatsappAccountId: input.whatsappAccountId ?? null,
    createdById: ctx.userId,
    name: input.name,
    category: input.category as TemplateCategory,
    language: input.language,
    headerType: input.headerType as TemplateHeaderType,
    headerContent: input.headerText?.trim() || null,
    body: input.body.trim(),
    footer: input.footer?.trim() || null,
    buttons,
    variables,
    estimatedCostPerMessage: estimatedCost,
    status: TemplateStatus.DRAFT,
  });

  await recordActivityLog(ctx, {
    module: "Message Templates",
    category: "Templates",
    action: "CREATED",
    entityType: "MessageTemplate",
    entityId: createdRow.id,
    affectedResource: createdRow.name,
    description: `Created WhatsApp template "${createdRow.name}" (${createdRow.category}) as DRAFT`,
  });

  let finalDto = mapPrismaTemplateToDTO(createdRow);
  let submissionNote: string | undefined;

  if (input.submitAfterCreate) {
    try {
      const submitted = await submitTemplateForSession(
        ctx,
        createdRow.id,
        input.whatsappAccountId ?? undefined
      );
      finalDto = submitted.template;
      submissionNote = submitted.message;
    } catch (err) {
      submissionNote =
        err instanceof Error
          ? err.message
          : "Saved as DRAFT. Meta Cloud API submission requires valid credentials.";
    }
  }

  return {
    template: finalDto,
    managed: mapTemplateDTOToManagedTemplate(finalDto),
    submissionNote,
  };
}

export async function updateTemplateForSession(
  ctx: AuthSessionContext,
  input: UpdateTemplateInput
): Promise<{ template: TemplateDTO; managed: ManagedTemplate }> {
  const existing = await findTemplateByIdForOrg(ctx.organizationId, input.id);
  if (!existing) {
    throw new Error("Template not found in active workspace.");
  }

  if (
    existing.status !== "DRAFT" &&
    existing.status !== "REJECTED" &&
    existing.status !== "PAUSED"
  ) {
    throw new Error(
      `Templates in ${existing.status} status cannot be edited directly. Duplicate the template to create an editable draft.`
    );
  }

  const nextName = input.name ?? existing.name;
  const nextLanguage = input.language ?? existing.language;
  const collision = await findTemplateByNameLanguage(
    ctx.organizationId,
    nextName,
    nextLanguage,
    existing.id
  );
  if (collision) {
    throw new Error(
      `Another template named "${nextName}" already uses language ${nextLanguage}.`
    );
  }

  const nextCategory = (input.category ?? existing.category) as TemplateCategoryCode;
  const nextHeaderType = (input.headerType ??
    existing.headerType) as TemplateHeaderTypeCode;
  const nextHeaderContent =
    input.headerText !== undefined
      ? input.headerText.trim() || null
      : existing.headerContent;
  if (nextHeaderType === "TEXT" && !nextHeaderContent) {
    throw new Error("Header text is required when header type is TEXT.");
  }

  const nextBody = input.body?.trim() ?? existing.body;
  const nextFooter =
    input.footer !== undefined ? input.footer.trim() || null : existing.footer;
  const existingButtons = parseButtonsJson(existing.buttons);
  const nextButtons =
    input.buttons !== undefined
      ? normalizeButtonsForStorage(input.buttons)
      : existingButtons;

  const existingSampleMap = Object.fromEntries(
    existing.variables.map((v) => [v.key.replace(/[{}]/g, ""), v.sampleValue ?? ""])
  );
  const nextVariables = buildVariablesList(
    nextBody,
    input.sampleValues ?? existingSampleMap
  );

  const updatedRow = await updateTemplateRecord({
    organizationId: ctx.organizationId,
    id: existing.id,
    name: nextName,
    category: nextCategory as TemplateCategory,
    language: nextLanguage,
    headerType: nextHeaderType as TemplateHeaderType,
    headerContent: nextHeaderType === "NONE" ? null : nextHeaderContent,
    body: nextBody,
    footer: nextFooter,
    buttons: nextButtons,
    variables: nextVariables,
    estimatedCostPerMessage: getCategoryEstimatedCostUsd(nextCategory),
    whatsappAccountId:
      input.whatsappAccountId !== undefined
        ? input.whatsappAccountId
        : existing.whatsappAccountId,
    status: TemplateStatus.DRAFT,
  });

  await recordActivityLog(ctx, {
    module: "Message Templates",
    category: "Templates",
    action: "UPDATED",
    entityType: "MessageTemplate",
    entityId: updatedRow.id,
    affectedResource: updatedRow.name,
    description: `Updated WhatsApp template "${updatedRow.name}"`,
  });

  const dto = mapPrismaTemplateToDTO(updatedRow);
  return {
    template: dto,
    managed: mapTemplateDTOToManagedTemplate(dto),
  };
}

export async function duplicateTemplateForSession(
  ctx: AuthSessionContext,
  id: string
): Promise<{ template: TemplateDTO; managed: ManagedTemplate }> {
  const source = await findTemplateByIdForOrg(ctx.organizationId, id);
  if (!source) {
    throw new Error("Source template not found in active workspace.");
  }

  const baseCopy = `${source.name.slice(0, 50)}_copy`;
  const existingNames = new Set(
    await listExistingTemplateNames(ctx.organizationId, baseCopy)
  );
  let candidateName = baseCopy;
  let counter = 2;
  while (existingNames.has(candidateName)) {
    candidateName = `${baseCopy}_${counter}`;
    counter += 1;
  }

  const created = await createTemplateRecord({
    organizationId: ctx.organizationId,
    whatsappAccountId: source.whatsappAccountId,
    createdById: ctx.userId,
    name: candidateName,
    category: source.category,
    language: source.language,
    headerType: source.headerType,
    headerContent: source.headerContent,
    body: source.body,
    footer: source.footer,
    buttons: parseButtonsJson(source.buttons),
    variables: source.variables.map((v) => ({
      key: v.key.replace(/[{}]/g, ""),
      sampleValue: v.sampleValue ?? "",
    })),
    estimatedCostPerMessage: Number(source.estimatedCostPerMessage),
    status: TemplateStatus.DRAFT,
    metaTemplateId: null,
    rejectionReason: null,
  });

  await recordActivityLog(ctx, {
    module: "Message Templates",
    category: "Templates",
    action: "CREATED",
    entityType: "MessageTemplate",
    entityId: created.id,
    affectedResource: created.name,
    description: `Duplicated template "${source.name}" as draft "${created.name}"`,
  });

  const dto = mapPrismaTemplateToDTO(created);
  return {
    template: dto,
    managed: mapTemplateDTOToManagedTemplate(dto),
  };
}

export async function deleteTemplateForSession(
  ctx: AuthSessionContext,
  id: string
): Promise<{ deleted: true; deletedOnProvider: boolean; providerNote?: string }> {
  const existing = await findTemplateByIdForOrg(ctx.organizationId, id);
  if (!existing) {
    throw new Error("Template not found in active workspace.");
  }

  let deletedOnProvider = false;
  let providerNote: string | undefined;

  if (existing.metaTemplateId || existing.status !== "DRAFT") {
    const providerRes = await deleteMetaTemplateForAccount({
      organizationId: ctx.organizationId,
      whatsappAccountId: existing.whatsappAccountId,
      templateName: existing.name,
      metaTemplateId: existing.metaTemplateId,
    });
    deletedOnProvider = providerRes.deletedOnProvider;
    providerNote = providerRes.error;
  }

  await deleteTemplateRecord(ctx.organizationId, id);

  await recordActivityLog(ctx, {
    module: "Message Templates",
    category: "Templates",
    action: "DELETED",
    entityType: "MessageTemplate",
    entityId: id,
    affectedResource: existing.name,
    description: `Deleted message template "${existing.name}"`,
  });

  return {
    deleted: true,
    deletedOnProvider,
    providerNote,
  };
}

export async function submitTemplateForSession(
  ctx: AuthSessionContext,
  id: string,
  whatsappAccountId?: string
): Promise<{
  template: TemplateDTO;
  managed: ManagedTemplate;
  message: string;
}> {
  const existing = await findTemplateByIdForOrg(ctx.organizationId, id);
  if (!existing) {
    throw new Error("Template not found in active workspace.");
  }

  if (existing.status === "APPROVED") {
    throw new Error("Template is already approved on Meta Cloud API.");
  }
  if (existing.status === "PENDING") {
    throw new Error(
      "Template is already pending Meta review. Refresh status instead."
    );
  }

  // Ensure every dynamic placeholder has a sample value for Meta review
  const missingSamples = existing.variables.filter(
    (v) => !(v.sampleValue ?? "").trim()
  );
  if (missingSamples.length > 0) {
    throw new Error(
      `Provide example values for variables before submitting to Meta (${missingSamples.map((v) => `{{${v.key.replace(/[{}]/g, "")}}}`).join(", ")}).`
    );
  }

  const dtoBefore = mapPrismaTemplateToDTO(existing);
  const payload = buildMetaTemplatePayload({
    name: dtoBefore.name,
    category: dtoBefore.category as TemplateCategory,
    language: dtoBefore.language,
    headerType: dtoBefore.headerType,
    headerContent: dtoBefore.headerContent,
    body: dtoBefore.body,
    footer: dtoBefore.footer,
    sampleValues: dtoBefore.sampleValues,
    buttons: dtoBefore.buttons.map((b) => ({
      type: b.type,
      label: b.label,
      value: b.value,
    })),
  });

  const targetAccountId = whatsappAccountId ?? existing.whatsappAccountId;
  const creds = await resolveWabaTemplateCredentials(
    ctx.organizationId,
    targetAccountId
  );

  if (!creds.configured) {
    throw new Error(
      creds.error ??
        "WhatsApp Cloud API credentials are not configured. Template remains a DRAFT."
    );
  }

  const submission = await createMetaTemplateForAccount({
    organizationId: ctx.organizationId,
    whatsappAccountId: targetAccountId,
    payload,
  });

  if (!submission.ok || !submission.metaTemplateId) {
    throw new Error(
      submission.error ??
        "Meta Cloud API rejected template submission. Template status was not modified."
    );
  }

  const updatedRow = await markTemplateSubmittedToMeta({
    id: existing.id,
    metaTemplateId: submission.metaTemplateId,
    status: (submission.status ?? "PENDING") as TemplateStatus,
    whatsappAccountId: creds.whatsappAccountId,
  });

  await recordActivityLog(ctx, {
    module: "Message Templates",
    category: "Templates",
    action: "UPDATED",
    entityType: "MessageTemplate",
    entityId: updatedRow.id,
    affectedResource: updatedRow.name,
    description: `Submitted "${updatedRow.name}" to Meta Cloud API (ID: ${submission.metaTemplateId}, status: ${updatedRow.status})`,
  });

  const finalDto = mapPrismaTemplateToDTO(updatedRow);
  return {
    template: finalDto,
    managed: mapTemplateDTOToManagedTemplate(finalDto),
    message: `Submitted to Meta Cloud API (Template ID: ${submission.metaTemplateId}, Status: ${finalDto.status}).`,
  };
}

export async function syncTemplateStatusForSession(
  ctx: AuthSessionContext,
  params: { templateId?: string; whatsappAccountId?: string }
): Promise<{
  syncedCount: number;
  updatedCount: number;
  template?: TemplateDTO;
  managed?: ManagedTemplate;
}> {
  let targetAccountId = params.whatsappAccountId;
  let templateNameFilter: string | undefined;

  if (params.templateId) {
    const existing = await findTemplateByIdForOrg(
      ctx.organizationId,
      params.templateId
    );
    if (!existing) {
      throw new Error("Template not found in active workspace.");
    }
    targetAccountId = targetAccountId ?? existing.whatsappAccountId ?? undefined;
    templateNameFilter = existing.name;
  }

  const result = await syncMetaTemplatesForAccount(
    ctx.organizationId,
    targetAccountId,
    templateNameFilter
  );

  if (!result.configured) {
    throw new Error(
      result.error ??
        "WhatsApp Cloud API credentials are not configured. Configure WABA credentials to sync template status."
    );
  }
  if (!result.ok) {
    throw new Error(result.error ?? "Failed to sync template statuses from Meta.");
  }

  let refreshedDto: TemplateDTO | undefined;
  let refreshedManaged: ManagedTemplate | undefined;
  if (params.templateId) {
    const refreshed = await findTemplateByIdForOrg(
      ctx.organizationId,
      params.templateId
    );
    if (refreshed) {
      refreshedDto = mapPrismaTemplateToDTO(refreshed);
      refreshedManaged = mapTemplateDTOToManagedTemplate(refreshedDto);
    }
  }

  if (result.updatedCount > 0) {
    void dispatchConnectFlowEvent({
      organizationId: ctx.organizationId,
      eventType: "template.status_updated",
      externalEventId: `tpl:${params.templateId ?? ctx.organizationId}:sync:${Date.now()}`,
      data: {
        templateId: params.templateId ?? null,
        name: refreshedDto?.name ?? null,
        status: refreshedDto?.status ?? null,
        syncedCount: result.syncedCount,
        updatedCount: result.updatedCount,
      },
    }).catch(() => {});
  }

  await recordActivityLog(ctx, {
    module: "Message Templates",
    category: "Templates",
    action: "UPDATED",
    entityType: "MessageTemplate",
    entityId: params.templateId,
    description: `Synced ${result.syncedCount} Meta templates (${result.updatedCount} updated locally)`,
  });

  return {
    syncedCount: result.syncedCount,
    updatedCount: result.updatedCount,
    template: refreshedDto,
    managed: refreshedManaged,
  };
}

export async function getTemplateCategoriesForSession(
  ctx: AuthSessionContext
): Promise<TemplateCategoryInfo[]> {
  const counts = await countTemplatesByCategory(ctx.organizationId);
  return TEMPLATE_CATEGORIES.map((cat) => ({
    ...cat,
    count: counts.get(cat.code as TemplateCategory) ?? 0,
  }));
}
