"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { recordActivityLog, runAuthenticatedAction } from "@/lib/auth";
import { generateSecureToken, sha256Hex } from "@/lib/auth/encryption";
import { prisma } from "@/lib/prisma";
import { createApiKeySchema } from "../schemas/developers.schema";

const keyIdSchema = z.object({ id: z.string().uuid() });

function resolveExpiryDate(
  exp: "30_days" | "90_days" | "1_year" | "never"
): Date | null {
  const now = Date.now();
  switch (exp) {
    case "30_days":
      return new Date(now + 30 * 24 * 60 * 60 * 1000);
    case "90_days":
      return new Date(now + 90 * 24 * 60 * 60 * 1000);
    case "1_year":
      return new Date(now + 365 * 24 * 60 * 60 * 1000);
    case "never":
      return null;
  }
}

export async function createApiKeyAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "integrations.api.manage",
    schema: createApiKeySchema,
    input,
    handler: async (ctx, parsed) => {
      const rawKey = generateSecureToken("cf_live");
      const prefix = `${rawKey.slice(0, 12)}••••`;

      const created = await prisma.apiKey.create({
        data: {
          organizationId: ctx.organizationId,
          name: parsed.name,
          description: parsed.description || null,
          keyPrefix: prefix,
          hashedKey: sha256Hex(rawKey),
          permissions: parsed.permissions,
          createdById: ctx.userId,
          expiresAt: resolveExpiryDate(parsed.expiration),
        },
      });

      await recordActivityLog(ctx, {
        module: "API & Webhooks",
        category: "API",
        action: "CREATED",
        entityType: "ApiKey",
        entityId: created.id,
        affectedResource: prefix,
        description: `Generated scoped API key "${created.name}" (${prefix})`,
        isSecurityEvent: true,
      });

      revalidatePath("/dashboard/developers");
      // Return raw token strictly once in-memory; never stored plaintext in DB
      return { id: created.id, prefix, oneTimeToken: rawKey };
    },
  });
}

export async function revokeApiKeyAction(input: unknown) {
  return runAuthenticatedAction({
    permission: "integrations.api.manage",
    schema: keyIdSchema,
    input,
    handler: async (ctx, parsed) => {
      const updated = await prisma.apiKey.updateMany({
        where: { id: parsed.id, organizationId: ctx.organizationId },
        data: { revokedAt: new Date() },
      });
      if (updated.count === 0) throw new Error("API key not found.");

      await recordActivityLog(ctx, {
        module: "API & Webhooks",
        category: "API",
        action: "DELETED",
        entityType: "ApiKey",
        entityId: parsed.id,
        description: "Revoked API key",
        isSecurityEvent: true,
      });

      revalidatePath("/dashboard/developers");
      return { revoked: true };
    },
  });
}

