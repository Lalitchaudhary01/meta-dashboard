import { cookies } from "next/headers";

import {
  getSessionContext,
  recordActivityLog,
  SESSION_COOKIE_NAME,
  setSessionCookies,
  verifySignedSessionCookie,
  type AuthSessionContext,
} from "@/lib/auth";
import {
  generateSecureToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from "@/lib/auth/encryption";
import { clampSessionTimeoutMinutes } from "@/lib/auth/session-cookie";
import { isAdminRoleName } from "@/lib/permissions";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { appendAuditLog, appendSecurityEvent } from "@/server/services/audit.service";
import { assertCanAddTeamMember } from "@/features/billing/services/usage-enforcement.service";
import {
  countActiveAdminMembersExcluding,
  createOrganizationForExistingUser,
  findActiveMembershipForOrg,
  findInvitationByTokenHash,
  findOrganizationMembersScoped,
  listUserActiveOrganizations,
} from "../repositories/organization.repository";
import type {
  AcceptInvitationInput,
  CreateOrganizationInput,
  InviteOrganizationMemberInput,
  RejectInvitationInput,
  UpdateOrganizationInput,
} from "../schemas/organization.schema";
import type {
  InvitationPreview,
  OrganizationSummary,
} from "../types/organization.types";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function canAssignTargetRole(params: {
  actorRoleNames: readonly string[];
  targetRoleName: string;
}): boolean {
  if (isAdminRoleName(params.targetRoleName)) {
    return params.actorRoleNames.some(isAdminRoleName);
  }
  return true;
}

export async function createOrganizationForUser(
  ctx: AuthSessionContext,
  input: CreateOrganizationInput
) {
  const slugBase =
    input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "workspace";
  const slug = `${slugBase}-${Date.now().toString(36)}`;

  const created = await createOrganizationForExistingUser({
    userId: ctx.userId,
    userName: ctx.userName,
    userEmail: ctx.userEmail,
    name: input.name,
    legalName: input.legalName || undefined,
    email: (input.email || ctx.userEmail).toLowerCase(),
    phone: input.phone || undefined,
    website: input.website || undefined,
    slug,
  });

  // Switch active organization cookie to the newly created organization
  const cookieStore = await cookies();
  const rawSession = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const rawToken = rawSession ? verifySignedSessionCookie(rawSession) : null;
  if (rawToken) {
    await setSessionCookies(rawToken, created.organizationId);
  }

  await appendAuditLog({
    organizationId: created.organizationId,
    userId: ctx.userId,
    module: "Organization",
    category: "Settings",
    action: "CREATED",
    entityType: "Organization",
    entityId: created.organizationId,
    affectedResource: created.name,
    description: `Created organization "${created.name}".`,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    isSecurityEvent: true,
  });

  return created;
}

export async function getUserOrganizationsSummary(
  userId: string
): Promise<OrganizationSummary[]> {
  const rows = await listUserActiveOrganizations(userId);
  return rows.map((m) => ({
    id: m.organization.id,
    name: m.organization.name,
    legalName: m.organization.legalName,
    slug: m.organization.slug,
    email: m.organization.email,
    phone: m.organization.phone,
    website: m.organization.website,
    workspaceId: m.organization.workspaces[0]?.id ?? "",
    workspaceName: m.organization.workspaces[0]?.name ?? "Default Workspace",
    roleNames: m.userRoles.map((ur) => ur.role.name),
  }));
}

export async function switchUserActiveOrganization(
  ctx: AuthSessionContext,
  organizationId: string
) {
  const membership = await findActiveMembershipForOrg(ctx.userId, organizationId);
  if (!membership) {
    throw new Error("You do not have an active membership in this organization.");
  }

  const cookieStore = await cookies();
  const rawSession = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const rawToken = rawSession ? verifySignedSessionCookie(rawSession) : null;
  if (!rawToken) {
    throw new Error("Session cookie is missing or invalid.");
  }

  const timeoutSec =
    clampSessionTimeoutMinutes(
      membership.organization.securitySettings?.sessionTimeout
    ) * 60;
  await setSessionCookies(rawToken, membership.organizationId, timeoutSec);

  await appendAuditLog({
    organizationId: membership.organizationId,
    userId: ctx.userId,
    module: "Organization",
    category: "Authentication",
    action: "UPDATED",
    entityType: "Organization",
    entityId: membership.organizationId,
    affectedResource: membership.organization.name,
    description: `Switched active workspace to ${membership.organization.name}.`,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return { organizationId: membership.organizationId };
}

export async function updateOrganizationProfile(
  ctx: AuthSessionContext,
  input: UpdateOrganizationInput
) {
  const updated = await prisma.organization.update({
    where: { id: ctx.organizationId },
    data: {
      name: input.name,
      legalName: input.legalName,
      email: input.email.toLowerCase(),
      phone: input.phone ?? null,
      website: input.website || null,
    },
  });

  await recordActivityLog(ctx, {
    module: "General Settings",
    category: "Settings",
    action: "UPDATED",
    entityType: "Organization",
    entityId: updated.id,
    affectedResource: updated.name,
    description: `Updated organization profile for ${updated.name}`,
  });

  return { id: updated.id };
}

export async function listOrganizationMembersForSession(
  ctx: AuthSessionContext
) {
  const rows = await findOrganizationMembersScoped(ctx.organizationId);
  return rows.map((m) => ({
    id: m.id,
    userId: m.userId,
    name: m.user.name,
    email: m.user.email,
    department: m.department,
    status: m.status,
    roleId: m.userRoles[0]?.role.id ?? "",
    roleName: m.userRoles[0]?.role.name ?? "Member",
    joinedAt: m.joinedAt.toISOString(),
  }));
}

export async function inviteMemberToOrganization(
  ctx: AuthSessionContext,
  input: InviteOrganizationMemberInput
) {
  const role = await prisma.role.findFirst({
    where: { id: input.roleId, organizationId: ctx.organizationId },
  });
  if (!role) {
    throw new Error("Selected role does not belong to this organization.");
  }

  if (!canAssignTargetRole({ actorRoleNames: ctx.roleNames, targetRoleName: role.name })) {
    throw new Error("Only an organization ADMIN can invite or assign the ADMIN role.");
  }

  await assertCanAddTeamMember(ctx.organizationId);

  const emailLower = input.email.toLowerCase();
  const existingMember = await prisma.organizationMember.findFirst({
    where: {
      organizationId: ctx.organizationId,
      user: { email: emailLower },
    },
    select: { id: true },
  });
  if (existingMember) {
    throw new Error("A member with this email already belongs to this organization.");
  }

  const existingPendingInvite = await prisma.invitation.findFirst({
    where: {
      organizationId: ctx.organizationId,
      email: emailLower,
      status: "PENDING",
      expiresAt: { gt: new Date() },
    },
    select: { id: true },
  });
  if (existingPendingInvite) {
    throw new Error("An active invitation is already pending for this email.");
  }

  const rawInviteToken = generateSecureToken("inv");
  const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);

  const invitation = await prisma.invitation.create({
    data: {
      organizationId: ctx.organizationId,
      email: emailLower,
      roleId: role.id,
      department: input.department,
      message: input.invitationMessage || null,
      tokenHash: sha256Hex(rawInviteToken),
      expiresAt,
      invitedById: ctx.userId,
    },
  });

  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  ).replace(/\/$/, "");
  const inviteUrl = `${appUrl}/invite/${encodeURIComponent(rawInviteToken)}`;

  if (
    process.env.INVITATION_WEBHOOK_URL &&
    (await import("@/lib/security/url-safety")).isSafePublicHttpsUrl(
      process.env.INVITATION_WEBHOOK_URL
    )
  ) {
    void fetch(process.env.INVITATION_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "organization_invitation",
        email: emailLower,
        organizationName: ctx.organizationName,
        roleName: role.name,
        inviteUrl,
        expiresAt: expiresAt.toISOString(),
      }),
    }).catch(() => {});
  } else if (process.env.NODE_ENV !== "production") {
    console.info(
      `[ConnectFlow Invite] Invitation URL for ${emailLower} (${ctx.organizationName}): ${inviteUrl}`
    );
  }

  await recordActivityLog(ctx, {
    module: "Team Members",
    category: "Team Management",
    action: "CREATED",
    entityType: "Invitation",
    entityId: invitation.id,
    affectedResource: emailLower,
    description: `Invited ${emailLower} to ${ctx.organizationName} with role ${role.name}`,
    isSecurityEvent: true,
  });

  return {
    id: invitation.id,
    inviteUrl: process.env.NODE_ENV !== "production" ? inviteUrl : undefined,
  };
}

export async function getInvitationPreviewByToken(
  rawToken: string
): Promise<InvitationPreview | null> {
  if (!isDatabaseConfigured() || !rawToken || rawToken.trim().length < 16) {
    return null;
  }

  const tokenHash = sha256Hex(rawToken.trim());
  const inv = await findInvitationByTokenHash(tokenHash);
  if (!inv) return null;

  const isExpired =
    inv.status === "EXPIRED" ||
    (inv.status === "PENDING" && inv.expiresAt.getTime() <= Date.now());

  const existingUser = await prisma.user.findUnique({
    where: { email: inv.email.toLowerCase() },
    select: { id: true },
  });

  return {
    id: inv.id,
    organizationId: inv.organizationId,
    organizationName: inv.organization.name,
    invitedEmail: inv.email,
    roleName: inv.role.name,
    department: inv.department,
    message: inv.message,
    status: isExpired ? "EXPIRED" : inv.status,
    expiresAt: inv.expiresAt.toISOString(),
    userExists: Boolean(existingUser),
  };
}

export async function acceptOrganizationInvitation(
  input: AcceptInvitationInput,
  meta: { ipAddress: string; userAgent: string }
): Promise<{ organizationId: string }> {
  const tokenHash = sha256Hex(input.token.trim());
  const invitation = await findInvitationByTokenHash(tokenHash);
  if (!invitation) {
    throw new Error("Invitation link is invalid or was revoked.");
  }
  if (invitation.status !== "PENDING") {
    throw new Error(`Invitation is already ${invitation.status.toLowerCase()}.`);
  }
  if (invitation.expiresAt.getTime() <= Date.now()) {
    await prisma.invitation.update({
      where: { id: invitation.id },
      data: { status: "EXPIRED" },
    });
    throw new Error("This invitation link has expired.");
  }
  if (invitation.organization.status !== "ACTIVE") {
    throw new Error("Target organization is not active.");
  }

  const emailLower = invitation.email.toLowerCase();
  const currentSession = await getSessionContext();
  if (currentSession && currentSession.userEmail.toLowerCase() !== emailLower) {
    throw new Error(
      `This invitation was issued for ${emailLower}. Sign out or switch to that account to accept it.`
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: emailLower },
  });

  if (existingUser) {
    if (!currentSession) {
      if (
        !input.existingAccountPassword ||
        !existingUser.passwordHash ||
        !verifyPassword(input.existingAccountPassword, existingUser.passwordHash)
      ) {
        throw new Error("Enter your current account password to accept this invitation.");
      }
    }
    if (existingUser.status !== "ACTIVE") {
      throw new Error("Your user account is inactive.");
    }
  } else {
    if (!input.name || !input.password) {
      throw new Error("Full name and a strong password are required to activate your account.");
    }
  }

  const rawSessionToken = generateSecureToken("sess");
  const expiresAt = new Date(Date.now() + clampSessionTimeoutMinutes() * 60_000);

  const txResult = await prisma.$transaction(async (tx) => {
    // Re-check pending state atomically to guarantee single-use acceptance
    const updatedCount = await tx.invitation.updateMany({
      where: {
        id: invitation.id,
        status: "PENDING",
        expiresAt: { gt: new Date() },
      },
      data: {
        status: "ACCEPTED",
        acceptedAt: new Date(),
      },
    });
    if (updatedCount.count !== 1) {
      throw new Error("Invitation has already been accepted or expired.");
    }

    const user = existingUser
      ? existingUser
      : await tx.user.create({
          data: {
            name: input.name!,
            email: emailLower,
            passwordHash: hashPassword(input.password!),
            passwordUpdatedAt: new Date(),
            lastLoginAt: new Date(),
            status: "ACTIVE",
          },
        });

    if (!existingUser) {
      await tx.notificationPreference.create({ data: { userId: user.id } });
    }

    const existingMember = await tx.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: invitation.organizationId,
          userId: user.id,
        },
      },
    });

    const member = existingMember
      ? await tx.organizationMember.update({
          where: { id: existingMember.id },
          data: {
            department: invitation.department,
            status: "ACTIVE",
            lastActiveAt: new Date(),
          },
        })
      : await tx.organizationMember.create({
          data: {
            organizationId: invitation.organizationId,
            userId: user.id,
            department: invitation.department,
            status: "ACTIVE",
            lastActiveAt: new Date(),
          },
        });

    await tx.userRole.deleteMany({ where: { memberId: member.id } });
    await tx.userRole.create({
      data: { memberId: member.id, roleId: invitation.roleId },
    });

    if (!currentSession) {
      await tx.userSession.create({
        data: {
          userId: user.id,
          tokenHash: sha256Hex(rawSessionToken),
          ipAddress: meta.ipAddress,
          browser: meta.userAgent.slice(0, 64),
          expiresAt,
        },
      });
    }

    return { userId: user.id, memberId: member.id };
  });

  if (currentSession) {
    const cookieStore = await cookies();
    const rawCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const rawExisting = rawCookie ? verifySignedSessionCookie(rawCookie) : null;
    if (rawExisting) {
      await setSessionCookies(rawExisting, invitation.organizationId);
    }
  } else {
    await setSessionCookies(rawSessionToken, invitation.organizationId);
  }

  await appendAuditLog({
    organizationId: invitation.organizationId,
    userId: txResult.userId,
    module: "Team Members",
    category: "Team Management",
    action: "CREATED",
    entityType: "OrganizationMember",
    entityId: txResult.memberId,
    affectedResource: emailLower,
    description: `${emailLower} accepted invitation and joined as ${invitation.role.name}.`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    isSecurityEvent: true,
  });

  return { organizationId: invitation.organizationId };
}

export async function rejectOrganizationInvitation(
  input: RejectInvitationInput,
  meta: { ipAddress: string; userAgent: string }
) {
  const tokenHash = sha256Hex(input.token.trim());
  const invitation = await findInvitationByTokenHash(tokenHash);
  if (!invitation) {
    throw new Error("Invitation link is invalid.");
  }
  if (invitation.status !== "PENDING") {
    throw new Error(`Invitation is already ${invitation.status.toLowerCase()}.`);
  }

  await prisma.invitation.update({
    where: { id: invitation.id },
    data: { status: "CANCELLED" },
  });

  await appendSecurityEvent({
    organizationId: invitation.organizationId,
    category: "Team Management",
    title: "Invitation declined",
    details: `Invitation for ${invitation.email} was declined from ${meta.ipAddress}`,
    severity: "INFO",
    ipAddress: meta.ipAddress,
  });

  return { rejected: true };
}

export async function removeOrganizationMember(
  ctx: AuthSessionContext,
  targetId: string
) {
  if (targetId.startsWith("inv:")) {
    const invId = targetId.slice(4);
    const updated = await prisma.invitation.updateMany({
      where: { id: invId, organizationId: ctx.organizationId },
      data: { status: "CANCELLED" },
    });
    if (updated.count === 0) {
      throw new Error("Invitation not found in this organization.");
    }
  } else {
    const member = await prisma.organizationMember.findFirst({
      where: { id: targetId, organizationId: ctx.organizationId },
      include: {
        userRoles: { include: { role: { select: { name: true } } } },
      },
    });
    if (!member) {
      throw new Error("Member not found in this organization.");
    }
    if (member.userId === ctx.userId) {
      throw new Error("You cannot remove your own active membership.");
    }

    const holdsAdminRole = member.userRoles.some((ur) =>
      isAdminRoleName(ur.role.name)
    );
    if (holdsAdminRole) {
      const remainingAdmins = await countActiveAdminMembersExcluding(
        ctx.organizationId,
        member.id
      );
      if (remainingAdmins === 0) {
        throw new Error(
          "Cannot remove the last active ADMIN from the organization."
        );
      }
    }

    await prisma.organizationMember.delete({ where: { id: member.id } });
  }

  await recordActivityLog(ctx, {
    module: "Team Members",
    category: "Team Management",
    action: "DELETED",
    entityType: "OrganizationMember",
    entityId: targetId,
    description: "Removed member or cancelled pending workspace invitation",
    isSecurityEvent: true,
  });

  return { removedId: targetId };
}

