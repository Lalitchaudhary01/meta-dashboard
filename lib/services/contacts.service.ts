import { ConsentStatus, LeadStatus, Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { normalizePhoneE164 } from "@/lib/services/meta-whatsapp.service";
import type { SegmentDefinition } from "@/types/crm";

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

function mapConsentStatus(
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

  const duplicate = await prisma.contact.findFirst({
    where: {
      organizationId: input.organizationId,
      normalizedPhoneNumber: normalizedPhone,
      deletedAt: null,
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new Error(
      `A contact with phone number ${normalizedPhone} already exists in this workspace.`
    );
  }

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

/**
 * Pure marketing consent filter & deduplication helper used by Campaigns and tests.
 */
export function filterEligibleMarketingRecipients<
  T extends {
    id: string;
    normalizedPhoneNumber: string;
    optInStatus: "opted_in" | "pending" | "opted_out";
  },
>(
  contacts: readonly T[]
): {
  eligible: T[];
  excludedOptOutCount: number;
  excludedPendingCount: number;
  deduplicatedCount: number;
} {
  const seenPhones = new Set<string>();
  const eligible: T[] = [];
  let excludedOptOutCount = 0;
  let excludedPendingCount = 0;
  let deduplicatedCount = 0;

  for (const contact of contacts) {
    if (seenPhones.has(contact.normalizedPhoneNumber)) {
      deduplicatedCount += 1;
      continue;
    }
    seenPhones.add(contact.normalizedPhoneNumber);

    if (contact.optInStatus === "opted_out") {
      excludedOptOutCount += 1;
      continue;
    }
    if (contact.optInStatus === "pending") {
      excludedPendingCount += 1;
      continue;
    }

    eligible.push(contact);
  }

  return {
    eligible,
    excludedOptOutCount,
    excludedPendingCount,
    deduplicatedCount,
  };
}

export async function createContactGroupRecord(params: {
  organizationId: string;
  userId: string;
  name: string;
  description: string;
  color: string;
  type: "static" | "dynamic";
  memberIds: string[];
  tags: string[];
  segment?: SegmentDefinition;
}) {
  return prisma.$transaction(async (tx) => {
    const group = await tx.contactGroup.create({
      data: {
        organizationId: params.organizationId,
        name: params.name.trim(),
        description: params.description.trim(),
        color: params.color,
        type: params.type === "dynamic" ? "DYNAMIC" : "STATIC",
        segmentConditions: params.segment
          ? (params.segment as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        tags: params.tags,
        createdById: params.userId,
      },
    });

    if (params.type === "static" && params.memberIds.length > 0) {
      const validContacts = await tx.contact.findMany({
        where: {
          organizationId: params.organizationId,
          id: { in: params.memberIds },
          deletedAt: null,
        },
        select: { id: true },
      });

      if (validContacts.length > 0) {
        await tx.contactGroupMember.createMany({
          data: validContacts.map((c) => ({
            groupId: group.id,
            contactId: c.id,
          })),
          skipDuplicates: true,
        });
      }
    }

    return group;
  });
}

