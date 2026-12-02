"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enqueueIdempotentJob, QUEUE_NAMES } from "@/server/queue";
import { createContactRecord } from "../services/contact.server.service";
import { normalizePhoneE164 } from "@/server/integrations/meta-whatsapp.service";
import { contactFormSchema } from "../schemas/contact.schema";

const createContactInputSchema = contactFormSchema.extend({
  leadStatus: z
    .enum(["new", "qualified", "negotiation", "customer", "inactive"])
    .optional(),
});

const updateContactInputSchema = contactFormSchema.partial().extend({
  id: z.string().uuid(),
  leadStatus: z
    .enum(["new", "qualified", "negotiation", "customer", "inactive"])
    .optional(),
});

const deleteContactsSchema = z.object({
  contactIds: z.array(z.string().uuid()).min(1),
});

const addNoteSchema = z.object({
  contactId: z.string().uuid(),
  content: z.string().trim().min(2).max(500),
});

const importContactsSchema = z.object({
  fileName: z.string().trim().min(1).max(120),
  optInDefault: z.enum(["opted_in", "pending"]).default("pending"),
  rows: z
    .array(
      z.object({
        name: z.string().trim().min(2),
        countryCode: z.string().trim().regex(/^\+\d{1,4}$/),
        phone: z.string().trim().min(7),
        email: z.string().trim().optional(),
        company: z.string().trim().optional(),
        city: z.string().trim().optional(),
        country: z.string().trim().optional(),
      })
    )
    .min(1)
    .max(2000),
});

export async function createContactAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "contacts.create",
    schema: createContactInputSchema,
    input,
    handler: async (ctx, parsed) => {
      const tags = parsed.tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const leadMap = {
        new: "NEW",
        qualified: "QUALIFIED",
        negotiation: "NEGOTIATION",
        customer: "CUSTOMER",
        inactive: "INACTIVE",
      } as const;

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
        leadStatus: parsed.leadStatus ? leadMap[parsed.leadStatus] : "NEW",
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

      revalidatePath("/dashboard/contacts");
      return { id: created.id };
    },
  });
}

export async function updateContactAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "contacts.edit",
    schema: updateContactInputSchema,
    input,
    handler: async (ctx, parsed) => {
      const existing = await prisma.contact.findFirst({
        where: {
          id: parsed.id,
          organizationId: ctx.organizationId,
          deletedAt: null,
        },
      });
      if (!existing) throw new Error("Contact not found in workspace.");

      const nextPhone = parsed.phone ?? existing.phoneNumber;
      const nextCode = parsed.countryCode ?? existing.countryCode;
      const normalized = normalizePhoneE164(nextCode, nextPhone);

      const conflict = await prisma.contact.findFirst({
        where: {
          organizationId: ctx.organizationId,
          normalizedPhoneNumber: normalized,
          id: { not: existing.id },
          deletedAt: null,
        },
        select: { id: true },
      });
      if (conflict) {
        throw new Error(`Another contact already uses ${normalized}.`);
      }

      const leadMap = {
        new: "NEW",
        qualified: "QUALIFIED",
        negotiation: "NEGOTIATION",
        customer: "CUSTOMER",
        inactive: "INACTIVE",
      } as const;

      await prisma.$transaction(async (tx) => {
        await tx.contact.update({
          where: { id: existing.id },
          data: {
            fullName: parsed.name ?? existing.fullName,
            countryCode: nextCode,
            phoneNumber: nextPhone,
            normalizedPhoneNumber: normalized,
            email: parsed.email !== undefined ? parsed.email || null : existing.email,
            company: parsed.company ?? existing.company,
            city: parsed.city ?? existing.city,
            country: parsed.country ?? existing.country,
            status: parsed.leadStatus
              ? leadMap[parsed.leadStatus]
              : existing.status,
          },
        });

        if (parsed.optInStatus) {
          await tx.contactConsent.create({
            data: {
              contactId: existing.id,
              channel: "WHATSAPP",
              status:
                parsed.optInStatus === "opted_in"
                  ? "OPTED_IN"
                  : parsed.optInStatus === "opted_out"
                    ? "OPTED_OUT"
                    : "PENDING",
              source: parsed.optInSource ?? "Manual Workspace Update",
              consentedAt: parsed.optInStatus === "opted_in" ? new Date() : null,
              revokedAt: parsed.optInStatus === "opted_out" ? new Date() : null,
            },
          });
        }
      });

      await recordActivityLog(ctx, {
        module: "Contacts",
        action: "UPDATED",
        entityType: "Contact",
        entityId: existing.id,
        affectedResource: parsed.name ?? existing.fullName,
        description: `Updated contact ${parsed.name ?? existing.fullName}`,
      });

      revalidatePath("/dashboard/contacts");
      return { id: existing.id };
    },
  });
}

export async function deleteContactsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "contacts.delete",
    schema: deleteContactsSchema,
    input,
    handler: async (ctx, parsed) => {
      const updated = await prisma.contact.updateMany({
        where: {
          organizationId: ctx.organizationId,
          id: { in: parsed.contactIds },
          deletedAt: null,
        },
        data: { deletedAt: new Date() },
      });

      await recordActivityLog(ctx, {
        module: "Contacts",
        action: "DELETED",
        entityType: "Contact",
        description: `Soft-deleted ${updated.count} contact(s)`,
      });

      revalidatePath("/dashboard/contacts");
      return { count: updated.count };
    },
  });
}

export async function addContactNoteAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "contacts.edit",
    schema: addNoteSchema,
    input,
    handler: async (ctx, parsed) => {
      const contact = await prisma.contact.findFirst({
        where: {
          id: parsed.contactId,
          organizationId: ctx.organizationId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!contact) throw new Error("Contact not found.");

      const note = await prisma.contactNote.create({
        data: {
          contactId: contact.id,
          authorId: ctx.userId,
          content: parsed.content,
        },
      });

      revalidatePath("/dashboard/contacts");
      revalidatePath("/dashboard/inbox");
      return { id: note.id };
    },
  });
}

export async function importContactsAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "contacts.import",
    schema: importContactsSchema,
    input,
    handler: async (ctx, parsed) => {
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

      for (let i = 0; i < parsed.rows.length; i++) {
        const row = parsed.rows[i];
        try {
          const normalized = normalizePhoneE164(row.countryCode, row.phone);
          const exists = await prisma.contact.findFirst({
            where: {
              organizationId: ctx.organizationId,
              normalizedPhoneNumber: normalized,
              deletedAt: null,
            },
            select: { id: true },
          });

          if (exists) {
            skippedRows += 1;
            await prisma.contactImportRow.create({
              data: {
                importId: importBatch.id,
                rowIndex: i + 1,
                rawPayload: row,
                status: "SKIPPED",
                errorMessage: `Duplicate phone ${normalized}`,
              },
            });
            continue;
          }

          // IMPORTANT: Do NOT assume imported contacts have marketing consent unless explicitly opted_in.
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
            optInStatus: parsed.optInDefault,
            optInSource: `CSV Import (${parsed.fileName})`,
          });

          importedRows += 1;
          await prisma.contactImportRow.create({
            data: {
              importId: importBatch.id,
              rowIndex: i + 1,
              rawPayload: row,
              status: "IMPORTED",
              contactId: created.id,
            },
          });
        } catch (err) {
          failedRows += 1;
          await prisma.contactImportRow.create({
            data: {
              importId: importBatch.id,
              rowIndex: i + 1,
              rawPayload: row,
              status: "FAILED",
              errorMessage: err instanceof Error ? err.message : "Row invalid",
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
        "audit-import-summary",
        { importId: importBatch.id, organizationId: ctx.organizationId },
        `import:${importBatch.id}`
      );

      await recordActivityLog(ctx, {
        module: "Contacts",
        action: "CREATED",
        entityType: "ContactImport",
        entityId: importBatch.id,
        description: `Imported ${importedRows} contacts (${skippedRows} skipped, ${failedRows} failed) from ${parsed.fileName}`,
      });

      revalidatePath("/dashboard/contacts");
      return { importId: importBatch.id, importedRows, skippedRows, failedRows };
    },
  });
}

