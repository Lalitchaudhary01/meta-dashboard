import { ConsentStatus, LeadStatus } from "@prisma/client";

import { recordActivityLog, type AuthSessionContext } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizePhoneE164 } from "@/server/integrations/meta-whatsapp.service";
import { dispatchWorkflowTriggerEvent } from "@/server/queue/workflow-execution.service";
import { dispatchConnectFlowEvent } from "@/features/api-webhooks/services/webhook-dispatcher.service";
import { enqueueIdempotentJob, QUEUE_NAMES } from "@/server/queue";
import { assertCanCreateContacts } from "@/features/billing/services/usage-enforcement.service";
import {
  findContactByIdInOrg,
  findContactByPhoneInOrg,
  findContactsScoped,
  getContactOrgStats,
  mapPrismaContactToDto,
  softDeleteContactsInOrg,
  updateContactWithRelations,
} from "../repositories/contact.repository";
import {
  MAX_CSV_IMPORT_BYTES,
  MAX_CSV_IMPORT_ROWS,
  type CreateContactActionInput,
  type ExportContactsActionInput,
  type GetContactsQueryInput,
  type ImportContactsActionInput,
  type UpdateContactActionInput,
} from "../schemas/contact.schema";
import { buildContactsCsv } from "./contact.client.service";
import type {
  ExportContactsResult,
  ImportContactsSummary,
  PaginatedContactsResult,
} from "../types/contact.types";

export interface CreateContactInput {
  organizationId: string;
  userId: string;
  name: string;
  countryCode: string;
  phone: string;
  email?: string;
  company?: string;
  city?: string;
  country?: string;
  tags?: string[];
  groupIds?: string[];
  optInStatus: "opted_in" | "pending" | "opted_out";
  optInSource: string;
  leadStatus?: LeadStatus;
  initialNote?: string;
}

const LEAD_MAP = {
  new: "NEW",
  qualified: "QUALIFIED",
  negotiation: "NEGOTIATION",
  customer: "CUSTOMER",
  inactive: "INACTIVE",
} as const;

export function mapConsentStatus(
  status: "opted_in" | "pending" | "opted_out"
): ConsentStatus {
  switch (status) {
    case "opted_in":
      return "OPTED_IN";
    case "opted_out":
      return "OPTED_OUT";
    case "pending":
      return "PENDING";
  }
}

export async function createContactRecord(input: CreateContactInput) {
  const normalizedPhone = normalizePhoneE164(input.countryCode, input.phone);
  if (normalizedPhone.length < 8) {
    throw new Error("Invalid phone number.");
  }

  const duplicate = await findContactByPhoneInOrg(
    input.organizationId,
    normalizedPhone
  );

  if (duplicate) {
    throw new Error(
      `A contact with phone number ${normalizedPhone} already exists in this workspace.`
    );
  }

  await assertCanCreateContacts(input.organizationId, 1);

  const parts = input.name.trim().split(/\s+/);
  const firstName = parts[0] ?? input.name.trim();
  const lastName = parts.slice(1).join(" ") || null;

  return prisma.$transaction(async (tx) => {
    const contact = await tx.contact.create({
      data: {
        organizationId: input.organizationId,
        firstName,
        lastName,
        fullName: input.name.trim(),
        countryCode: input.countryCode.trim(),
        phoneNumber: input.phone.trim(),
        normalizedPhoneNumber: normalizedPhone,
        email: input.email?.trim() || null,
        company: input.company?.trim() || null,
        city: input.city?.trim() || null,
        country: input.country?.trim() || null,
        source: input.optInSource.trim(),
        status: input.leadStatus ?? "NEW",
        createdById: input.userId,
      },
    });

    await tx.contactConsent.create({
      data: {
        contactId: contact.id,
        channel: "WHATSAPP",
        purpose: "marketing_and_service",
        status: mapConsentStatus(input.optInStatus),
        source: input.optInSource.trim(),
        consentedAt: input.optInStatus === "opted_in" ? new Date() : null,
        revokedAt: input.optInStatus === "opted_out" ? new Date() : null,
      },
    });

    if (input.tags?.length) {
      for (const rawTag of input.tags) {
        const tagName = rawTag.trim();
        if (!tagName) continue;
        const tag = await tx.contactTag.upsert({
          where: {
            organizationId_name: {
              organizationId: input.organizationId,
              name: tagName,
            },
          },
          update: {},
          create: { organizationId: input.organizationId, name: tagName },
        });
        await tx.contactTagAssignment.upsert({
          where: { contactId_tagId: { contactId: contact.id, tagId: tag.id } },
          update: {},
          create: { contactId: contact.id, tagId: tag.id },
        });
      }
    }

    if (input.groupIds?.length) {
      const validGroups = await tx.contactGroup.findMany({
        where: {
          organizationId: input.organizationId,
          id: { in: input.groupIds },
          type: "STATIC",
        },
        select: { id: true },
      });
      for (const grp of validGroups) {
        await tx.contactGroupMember.upsert({
          where: {
            groupId_contactId: { groupId: grp.id, contactId: contact.id },
          },
          update: {},
          create: { groupId: grp.id, contactId: contact.id },
        });
      }
    }

    if (input.initialNote?.trim()) {
      await tx.contactNote.create({
        data: {
          contactId: contact.id,
          authorId: input.userId,
          content: input.initialNote.trim(),
        },
      });
    }

    return contact;
  });
}

export async function createContactForSession(
  ctx: AuthSessionContext,
  parsed: CreateContactActionInput
) {
  const tags = parsed.tagsText
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  const created = await createContactRecord({
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    name: parsed.name,
    countryCode: parsed.countryCode,
    phone: parsed.phone,
    email: parsed.email,
    company: parsed.company,
    city: parsed.city,
    country: parsed.country,
    tags,
    groupIds: parsed.groupIds,
    optInStatus: parsed.optInStatus,
    optInSource: parsed.optInSource,
    leadStatus: parsed.leadStatus ? LEAD_MAP[parsed.leadStatus] : "NEW",
    initialNote: parsed.notes,
  });

  await recordActivityLog(ctx, {
    module: "Contacts",
    action: "CREATED",
    entityType: "Contact",
    entityId: created.id,
    affectedResource: created.fullName,
    description: `Created contact ${created.fullName} (${created.normalizedPhoneNumber})`,
  });

  void dispatchWorkflowTriggerEvent({
    organizationId: ctx.organizationId,
    triggerType: "CONTACT_CREATED",
    triggerEventId: `contact:${created.id}:created`,
    contactId: created.id,
  }).catch(() => {});

  void dispatchConnectFlowEvent({
    organizationId: ctx.organizationId,
    eventType: "contact.created",
    externalEventId: `contact:${created.id}:created`,
    data: {
      contactId: created.id,
      fullName: created.fullName,
      phone: created.normalizedPhoneNumber,
      email: created.email,
      tags,
    },
  }).catch(() => {});

  if (tags.length > 0) {
    void dispatchWorkflowTriggerEvent({
      organizationId: ctx.organizationId,
      triggerType: "CONTACT_TAG_ADDED",
      triggerEventId: `contact:${created.id}:tag:${tags[0]}`,
      contactId: created.id,
      tagName: tags[0],
    }).catch(() => {});
  }

  return { id: created.id };
}

export async function updateContactForSession(
  ctx: AuthSessionContext,
  parsed: UpdateContactActionInput
) {
  const existing = await prisma.contact.findFirst({
    where: {
      id: parsed.id,
      organizationId: ctx.organizationId,
      deletedAt: null,
    },
  });
  if (!existing) {
    throw new Error("Contact not found in this organization.");
  }

  const nextPhone = parsed.phone ?? existing.phoneNumber;
  const nextCode = parsed.countryCode ?? existing.countryCode;
  const normalized = normalizePhoneE164(nextCode, nextPhone);
  if (normalized.length < 8) {
    throw new Error("Invalid phone number.");
  }

  const conflict = await findContactByPhoneInOrg(
    ctx.organizationId,
    normalized,
    existing.id
  );
  if (conflict) {
    throw new Error(`Another contact (${conflict.fullName}) already uses ${normalized}.`);
  }

  const nextName = parsed.name?.trim();
  const nameParts = nextName ? nextName.split(/\s+/) : null;
  const resolvedTags =
    parsed.tags !== undefined
      ? parsed.tags
      : parsed.tagsText !== undefined
        ? parsed.tagsText
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : undefined;

  await updateContactWithRelations({
    organizationId: ctx.organizationId,
    contactId: existing.id,
    ...(nextName
      ? {
          fullName: nextName,
          firstName: nameParts?.[0] ?? nextName,
          lastName: nameParts?.slice(1).join(" ") || null,
        }
      : {}),
    ...(parsed.countryCode !== undefined ? { countryCode: nextCode } : {}),
    ...(parsed.phone !== undefined ? { phoneNumber: nextPhone } : {}),
    normalizedPhoneNumber: normalized,
    ...(parsed.email !== undefined ? { email: parsed.email || null } : {}),
    ...(parsed.company !== undefined ? { company: parsed.company || null } : {}),
    ...(parsed.city !== undefined ? { city: parsed.city || null } : {}),
    ...(parsed.country !== undefined ? { country: parsed.country || null } : {}),
    ...(parsed.leadStatus ? { status: LEAD_MAP[parsed.leadStatus] } : {}),
    tags: resolvedTags,
    groupIds: parsed.groupIds,
    ...(parsed.optInStatus
      ? {
          optInStatus: mapConsentStatus(parsed.optInStatus),
          optInSource: parsed.optInSource ?? "Manual Workspace Update",
        }
      : {}),
  });

  await recordActivityLog(ctx, {
    module: "Contacts",
    action: "UPDATED",
    entityType: "Contact",
    entityId: existing.id,
    affectedResource: nextName ?? existing.fullName,
    description: `Updated contact ${nextName ?? existing.fullName}`,
  });

  void dispatchWorkflowTriggerEvent({
    organizationId: ctx.organizationId,
    triggerType: "CONTACT_UPDATED",
    triggerEventId: `contact:${existing.id}:updated:${Date.now()}`,
    contactId: existing.id,
  }).catch(() => {});

  void dispatchConnectFlowEvent({
    organizationId: ctx.organizationId,
    eventType: "contact.updated",
    externalEventId: `contact:${existing.id}:updated:${Date.now()}`,
    data: {
      contactId: existing.id,
      fullName: nextName ?? existing.fullName,
      tags: resolvedTags ?? [],
    },
  }).catch(() => {});

  if (resolvedTags && resolvedTags.length > 0) {
    void dispatchWorkflowTriggerEvent({
      organizationId: ctx.organizationId,
      triggerType: "CONTACT_TAG_ADDED",
      triggerEventId: `contact:${existing.id}:tag:${resolvedTags[0]}:${Date.now()}`,
      contactId: existing.id,
      tagName: resolvedTags[0],
    }).catch(() => {});
  }

  return { id: existing.id };
}

export async function deleteSingleContactForSession(
  ctx: AuthSessionContext,
  contactId: string
) {
  const count = await softDeleteContactsInOrg(ctx.organizationId, [contactId]);
  if (count === 0) {
    throw new Error("Contact not found in this organization.");
  }

  await recordActivityLog(ctx, {
    module: "Contacts",
    action: "DELETED",
    entityType: "Contact",
    entityId: contactId,
    description: `Deleted contact ${contactId}`,
  });

  void dispatchConnectFlowEvent({
    organizationId: ctx.organizationId,
    eventType: "contact.deleted",
    externalEventId: `contact:${contactId}:deleted:${Date.now()}`,
    data: { contactId },
  }).catch(() => {});

  return { count };
}

export async function bulkDeleteContactsForSession(
  ctx: AuthSessionContext,
  contactIds: string[]
) {
  const count = await softDeleteContactsInOrg(ctx.organizationId, contactIds);

  await recordActivityLog(ctx, {
    module: "Contacts",
    action: "DELETED",
    entityType: "Contact",
    description: `Bulk deleted ${count} contact(s)`,
  });

  for (const contactId of contactIds) {
    void dispatchConnectFlowEvent({
      organizationId: ctx.organizationId,
      eventType: "contact.deleted",
      externalEventId: `contact:${contactId}:deleted:${Date.now()}`,
      data: { contactId },
    }).catch(() => {});
  }

  return { count };
}

export async function getContactsForSession(
  ctx: AuthSessionContext,
  query: GetContactsQueryInput
): Promise<PaginatedContactsResult> {
  const skip = (query.page - 1) * query.pageSize;
  const [{ items, total }, stats] = await Promise.all([
    findContactsScoped({
      organizationId: ctx.organizationId,
      search: query.search,
      groupId: query.groupId,
      tag: query.tag,
      optInStatus: query.optInStatus,
      leadStatus: query.leadStatus,
      sortBy: query.sortBy,
      sortDir: query.sortDir,
      skip,
      take: query.pageSize,
    }),
    getContactOrgStats(ctx.organizationId),
  ]);

  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    stats,
  };
}

export async function getContactByIdForSession(
  ctx: AuthSessionContext,
  contactId: string
) {
  const row = await findContactByIdInOrg(ctx.organizationId, contactId);
  if (!row) {
    throw new Error("Contact not found in this organization.");
  }
  return mapPrismaContactToDto(row);
}

export function validateImportPayloadLimits(params: {
  fileSizeBytes?: number;
  rowCount: number;
}): { valid: true } | { valid: false; error: string } {
  if (params.fileSizeBytes && params.fileSizeBytes > MAX_CSV_IMPORT_BYTES) {
    return { valid: false, error: "CSV file exceeds 2 MB limit." };
  }
  if (params.rowCount > MAX_CSV_IMPORT_ROWS) {
    return {
      valid: false,
      error: `Import batch exceeds maximum ${MAX_CSV_IMPORT_ROWS} rows.`,
    };
  }
  if (params.rowCount === 0) {
    return { valid: false, error: "Import batch contains no rows." };
  }
  return { valid: true };
}

export async function importContactsForSession(
  ctx: AuthSessionContext,
  parsed: ImportContactsActionInput
): Promise<ImportContactsSummary> {
  const limitCheck = validateImportPayloadLimits({
    fileSizeBytes: parsed.fileSizeBytes,
    rowCount: parsed.rows.length,
  });
  if (!limitCheck.valid) {
    throw new Error(limitCheck.error);
  }

  const importBatch = await prisma.contactImport.create({
    data: {
      organizationId: ctx.organizationId,
      fileName: parsed.fileName,
      totalRows: parsed.rows.length,
      status: "PROCESSING",
      createdById: ctx.userId,
    },
  });

  let importedRows = 0;
  let skippedRows = 0;
  let failedRows = 0;
  const errors: Array<{ rowIndex: number; reason: string }> = [];
  const seenPhonesInBatch = new Set<string>();

  for (let i = 0; i < parsed.rows.length; i++) {
    const row = parsed.rows[i];
    const rowIndex = i + 1;
    try {
      const normalized = normalizePhoneE164(row.countryCode, row.phone);
      if (normalized.length < 8) {
        throw new Error("Invalid phone number length.");
      }

      if (seenPhonesInBatch.has(normalized)) {
        skippedRows += 1;
        errors.push({ rowIndex, reason: `Duplicate in CSV (${normalized})` });
        await prisma.contactImportRow.create({
          data: {
            importId: importBatch.id,
            rowIndex,
            rawPayload: row,
            status: "SKIPPED",
            errorMessage: `Duplicate phone in batch ${normalized}`,
          },
        });
        continue;
      }

      const exists = await findContactByPhoneInOrg(
        ctx.organizationId,
        normalized
      );
      if (exists) {
        skippedRows += 1;
        errors.push({
          rowIndex,
          reason: `Already exists in directory (${normalized})`,
        });
        await prisma.contactImportRow.create({
          data: {
            importId: importBatch.id,
            rowIndex,
            rawPayload: row,
            status: "SKIPPED",
            errorMessage: `Duplicate phone ${normalized}`,
          },
        });
        continue;
      }

      seenPhonesInBatch.add(normalized);

      const created = await createContactRecord({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        name: row.name,
        countryCode: row.countryCode,
        phone: row.phone,
        email: row.email,
        company: row.company,
        city: row.city,
        country: row.country,
        tags: row.tags,
        // Safety: default CSV imports stay pending unless caller explicitly sets opted_in
        optInStatus: parsed.optInDefault,
        optInSource: `CSV Import (${parsed.fileName})`,
      });

      importedRows += 1;
      await prisma.contactImportRow.create({
        data: {
          importId: importBatch.id,
          rowIndex,
          rawPayload: row,
          status: "IMPORTED",
          contactId: created.id,
        },
      });
    } catch (err) {
      failedRows += 1;
      const reason = err instanceof Error ? err.message : "Invalid row";
      errors.push({ rowIndex, reason });
      await prisma.contactImportRow.create({
        data: {
          importId: importBatch.id,
          rowIndex,
          rawPayload: row,
          status: "FAILED",
          errorMessage: reason,
        },
      });
    }
  }

  await prisma.contactImport.update({
    where: { id: importBatch.id },
    data: {
      importedRows,
      skippedRows,
      failedRows,
      status: "COMPLETED",
      completedAt: new Date(),
    },
  });

  await enqueueIdempotentJob(
    QUEUE_NAMES.CONTACT_IMPORTS,
    "csv-import",
    {
      importId: importBatch.id,
      organizationId: ctx.organizationId,
      importedRows,
      skippedRows,
      failedRows,
    },
    `import:${importBatch.id}`
  );

  await recordActivityLog(ctx, {
    module: "Contacts",
    action: "CREATED",
    entityType: "ContactImport",
    entityId: importBatch.id,
    affectedResource: parsed.fileName,
    description: `CSV import (${parsed.fileName}): ${importedRows} imported, ${skippedRows} skipped, ${failedRows} failed`,
  });

  return {
    batchId: importBatch.id,
    totalRows: parsed.rows.length,
    importedRows,
    skippedRows,
    failedRows,
    errors: errors.slice(0, 50),
  };
}

export async function exportContactsForSession(
  ctx: AuthSessionContext,
  input: ExportContactsActionInput
): Promise<ExportContactsResult> {
  const { items } = await findContactsScoped({
    organizationId: ctx.organizationId,
    contactIds: input.contactIds,
    search: input.search,
    groupId: input.groupId,
    tag: input.tag,
    optInStatus: input.optInStatus,
    leadStatus: input.leadStatus,
  });

  const csvContent = buildContactsCsv(items);

  await recordActivityLog(ctx, {
    module: "Contacts",
    action: "UPDATED",
    entityType: "ContactExport",
    description: `Exported ${items.length} contact(s) to CSV`,
  });

  return {
    fileName: `connectflow-contacts-${new Date().toISOString().slice(0, 10)}.csv`,
    csvContent,
    count: items.length,
  };
}
