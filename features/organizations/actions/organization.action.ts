"use server";

import { revalidatePath } from "next/cache";

import {
  assertSameOriginForMutation,
  AuthorizationError,
  getRequestMeta,
  mapZodFieldErrors,
  runAuthenticatedAction,
} from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/prisma";
import { checkRateLimitDistributed } from "@/server/middleware/rate-limit";
import { fail, ok } from "@/types/api";
import {
  acceptInvitationSchema,
  createOrganizationSchema,
  inviteOrganizationMemberSchema,
  rejectInvitationSchema,
  removeOrganizationMemberSchema,
  switchOrganizationSchema,
  updateOrganizationSchema,
} from "../schemas/organization.schema";
import {
  acceptOrganizationInvitation,
  createOrganizationForUser,
  getUserOrganizationsSummary,
  inviteMemberToOrganization,
  listOrganizationMembersForSession,
  rejectOrganizationInvitation,
  removeOrganizationMember,
  switchUserActiveOrganization,
  updateOrganizationProfile,
} from "../services/organization.service";
import { z } from "zod";

export async function createOrganizationAction(input: unknown) {
  const res = await runAuthenticatedAction({
    schema: createOrganizationSchema,
    input,
    rateLimitKey: "org:create",
    maxRequestsPerMinute: 10,
    handler: async (ctx, parsed) => {
      return createOrganizationForUser(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard");
  }
  return res;
}

export async function listUserOrganizationsAction() {
  return runAuthenticatedAction({
    schema: z.object({}).optional().default({}),
    input: {},
    handler: async (ctx) => {
      return getUserOrganizationsSummary(ctx.userId);
    },
  });
}

export async function switchOrganizationAction(input: unknown) {
  const res = await runAuthenticatedAction({
    schema: switchOrganizationSchema,
    input,
    handler: async (ctx, parsed) => {
      return switchUserActiveOrganization(ctx, parsed.organizationId);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard");
  }
  return res;
}

export async function updateOrganizationAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "settings.workspace.manage",
    schema: updateOrganizationSchema,
    input,
    handler: async (ctx, parsed) => {
      return updateOrganizationProfile(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard");
  }
  return res;
}

export async function listOrganizationMembersAction() {
  return runAuthenticatedAction({
    permission: "team.view",
    schema: z.object({}).optional().default({}),
    input: {},
    handler: async (ctx) => {
      return listOrganizationMembersForSession(ctx);
    },
  });
}

export async function inviteMemberAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "team.invite",
    schema: inviteOrganizationMemberSchema,
    input,
    rateLimitKey: "org:invite",
    maxRequestsPerMinute: 30,
    handler: async (ctx, parsed) => {
      return inviteMemberToOrganization(ctx, parsed);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/team");
  }
  return res;
}

export async function acceptInvitationAction(input: unknown) {
  if (!isDatabaseConfigured()) {
    return fail("PostgreSQL DATABASE_URL is not configured.");
  }

  try {
    await assertSameOriginForMutation();
  } catch (err) {
    if (err instanceof AuthorizationError) return fail(err.message);
    return fail("Request origin validation failed.");
  }

  const meta = await getRequestMeta();
  const limit = await checkRateLimitDistributed(`org:accept_invite:${meta.ipAddress}`, 15, 60_000);
  if (!limit.allowed) {
    return fail(`Too many attempts. Retry in ${limit.retryAfterSeconds}s.`);
  }

  const parsed = acceptInvitationSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "Validation failed. Please review the highlighted fields.",
      mapZodFieldErrors(parsed.error.issues)
    );
  }

  try {
    const result = await acceptOrganizationInvitation(parsed.data, meta);
    revalidatePath("/dashboard");
    return ok(result);
  } catch (err) {
    return fail(
      err instanceof Error ? err.message : "Could not accept invitation."
    );
  }
}

export async function rejectInvitationAction(input: unknown) {
  if (!isDatabaseConfigured()) {
    return fail("PostgreSQL DATABASE_URL is not configured.");
  }

  try {
    await assertSameOriginForMutation();
  } catch (err) {
    if (err instanceof AuthorizationError) return fail(err.message);
    return fail("Request origin validation failed.");
  }

  const meta = await getRequestMeta();
  const parsed = rejectInvitationSchema.safeParse(input);
  if (!parsed.success) {
    return fail("Invalid invitation token.");
  }

  try {
    const result = await rejectOrganizationInvitation(parsed.data, meta);
    return ok(result);
  } catch (err) {
    return fail(
      err instanceof Error ? err.message : "Could not decline invitation."
    );
  }
}

export async function removeMemberAction(input: unknown) {
  const res = await runAuthenticatedAction({
    permission: "team.suspend",
    schema: removeOrganizationMemberSchema,
    input,
    handler: async (ctx, parsed) => {
      return removeOrganizationMember(ctx, parsed.memberId);
    },
  });
  if (res.success) {
    revalidatePath("/dashboard/team");
  }
  return res;
}

