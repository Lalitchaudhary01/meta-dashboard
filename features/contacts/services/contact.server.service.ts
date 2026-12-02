import { ConsentStatus, LeadStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { normalizePhoneE164 } from "@/server/integrations/meta-whatsapp.service";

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

