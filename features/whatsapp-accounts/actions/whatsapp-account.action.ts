"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { encryptSecret } from "@/lib/auth/encryption";
import { prisma } from "@/lib/prisma";
import { normalizePhoneE164 } from "@/server/integrations/meta-whatsapp.service";
import { whatsappSetupSchema } from "../schemas/whatsapp-account.schema";

const connectWhatsAppInput = whatsappSetupSchema.extend({
  accessToken: z.string().trim().min(10, "Access token is required").optional(),
});

const updateAccountSchema = z.object({
  id: z.string().uuid(),
  businessName: z.string().trim().min(2).optional(),
  displayName: z.string().trim().min(2).optional(),
  status: z
    .enum([
      "NOT_CONNECTED",
      "PENDING_SETUP",
      "CONNECTED",
      "REQUIRES_ATTENTION",
      "DISCONNECTED",
    ])
    .optional(),
});

export async function connectWhatsAppAccountAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "whatsapp.manage",
    schema: connectWhatsAppInput,
    input,
    handler: async (ctx, parsed) => {
      const normalized = normalizePhoneE164(
        parsed.countryCode,
        parsed.phoneNumber
      );

      const encryptedToken = parsed.accessToken
        ? encryptSecret(parsed.accessToken)
        : null;

      const account = await prisma.$transaction(async (tx) => {
        const created = await tx.whatsAppAccount.create({
          data: {
            organizationId: ctx.organizationId,
            businessName: parsed.businessName,
            businessPortfolioId: parsed.portfolioId,
            wabaId: parsed.wabaId,
            status: encryptedToken ? "CONNECTED" : "PENDING_SETUP",
            qualityRating: "UNRATED",
            messagingLimit: "Tier pending Meta verification",
            templateSyncStatus: encryptedToken
              ? "Ready to sync"
              : "Awaiting System User access token",
            webhookStatus: "Pending Meta callback verification",
          },
        });

        await tx.whatsAppPhoneNumber.create({
          data: {
            whatsappAccountId: created.id,
            phoneNumberId: parsed.phoneNumberId,
            displayPhoneNumber: normalized || parsed.phoneNumber,
            verifiedName: parsed.displayName,
            status: encryptedToken ? "CONNECTED" : "PENDING_SETUP",
          },
        });

        if (encryptedToken) {
          await tx.whatsAppAccountCredential.create({
            data: {
              whatsappAccountId: created.id,
              encryptedAccessToken: encryptedToken,
              tokenType: "SYSTEM_USER",
            },
          });
        }

        await tx.whatsAppAccountEvent.create({
          data: {
            whatsappAccountId: created.id,
            title: encryptedToken
              ? "WhatsApp Cloud API credentials encrypted & stored"
              : "WhatsApp Business onboarding created (Pending token)",
            description: `Registered WABA ${parsed.wabaId} for ${parsed.businessName}`,
          },
        });

        return created;
      });

      await recordActivityLog(ctx, {
        module: "WhatsApp Accounts",
        category: "Integrations",
        action: "CREATED",
        entityType: "WhatsAppAccount",
        entityId: account.id,
        affectedResource: parsed.wabaId,
        description: `Configured WhatsApp account ${parsed.businessName}`,
        isSecurityEvent: true,
      });

      revalidatePath("/dashboard/channels/whatsapp");
      return { id: account.id, status: account.status };
    },
  });
}

export async function updateWhatsAppAccountAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "whatsapp.manage",
    schema: updateAccountSchema,
    input,
    handler: async (ctx, parsed) => {
      const account = await prisma.whatsAppAccount.findFirst({
        where: { id: parsed.id, organizationId: ctx.organizationId },
      });
      if (!account) throw new Error("WhatsApp account not found.");

      await prisma.$transaction(async (tx) => {
        await tx.whatsAppAccount.update({
          where: { id: account.id },
          data: {
            businessName: parsed.businessName ?? account.businessName,
            status: parsed.status ?? account.status,
          },
        });

        if (parsed.displayName) {
          await tx.whatsAppPhoneNumber.updateMany({
            where: { whatsappAccountId: account.id },
            data: { verifiedName: parsed.displayName },
          });
        }
      });

      await recordActivityLog(ctx, {
        module: "WhatsApp Accounts",
        category: "Integrations",
        action: "UPDATED",
        entityType: "WhatsAppAccount",
        entityId: account.id,
        description: `Updated WhatsApp account ${parsed.businessName ?? account.businessName}`,
        isSecurityEvent: Boolean(parsed.status),
      });

      revalidatePath("/dashboard/channels/whatsapp");
      return { id: account.id };
    },
  });
}

