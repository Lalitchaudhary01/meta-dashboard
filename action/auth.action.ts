"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  clearSessionCookies,
  getRequestMeta,
  getSessionContext,
  mapZodFieldErrors,
  setSessionCookies,
} from "@/lib/auth";
import {
  generateSecureToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from "@/lib/encryption";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { appendAuditLog, appendSecurityEvent } from "@/lib/services/audit.service";
import { fail, ok, type ActionResult } from "@/types/api";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, "Full name is required").max(80),
  organizationName: z
    .string()
    .trim()
    .min(2, "Organization name is required")
    .max(80),
  email: z.string().trim().email("Enter a valid work email"),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .regex(/[A-Z]/, "Include an uppercase letter")
    .regex(/[a-z]/, "Include a lowercase letter")
    .regex(/\d/, "Include a number"),
});

export async function loginAction(
  input: unknown
): Promise<ActionResult<{ organizationId: string }>> {
  if (!isDatabaseConfigured()) {
    return fail("PostgreSQL DATABASE_URL is not configured.");
  }

  const meta = await getRequestMeta();
  const rate = checkRateLimit(`auth:login:${meta.ipAddress}`, 15, 60_000);
  if (!rate.allowed) {
    return fail(`Too many sign-in attempts. Retry in ${rate.retryAfterSeconds}s.`);
  }

  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "Invalid sign-in details.",
      mapZodFieldErrors(parsed.error.issues)
    );
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
    include: {
      memberships: {
        where: { status: "ACTIVE" },
        orderBy: { joinedAt: "asc" },
        take: 1,
      },
    },
  });

  if (
    !user ||
    !user.passwordHash ||
    !verifyPassword(parsed.data.password, user.passwordHash)
  ) {
    if (user?.memberships[0]) {
      await appendSecurityEvent({
        organizationId: user.memberships[0].organizationId,
        userId: user.id,
        category: "Login",
        title: "Failed password login attempt",
        details: `Invalid credentials supplied from ${meta.ipAddress}`,
        severity: "WARNING",
        ipAddress: meta.ipAddress,
      });
    }
    return fail("Invalid email or password.");
  }

  if (user.status !== "ACTIVE" || user.memberships.length === 0) {
    return fail("Account is inactive or has no active workspace membership.");
  }

  const rawToken = generateSecureToken("sess");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await prisma.$transaction([
    prisma.userSession.create({
      data: {
        userId: user.id,
        tokenHash: sha256Hex(rawToken),
        ipAddress: meta.ipAddress,
        browser: meta.userAgent.slice(0, 64),
        expiresAt,
      },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    }),
  ]);

  const orgId = user.memberships[0].organizationId;
  await setSessionCookies(rawToken, orgId);

  await appendAuditLog({
    organizationId: orgId,
    userId: user.id,
    module: "Authentication",
    category: "Authentication",
    action: "LOGGED_IN",
    entityType: "UserSession",
    description: `${user.email} signed in.`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    isSecurityEvent: true,
  });

  revalidatePath("/dashboard");
  return ok({ organizationId: orgId });
}

export async function registerOrganizationAction(
  input: unknown
): Promise<ActionResult<{ organizationId: string }>> {
  if (!isDatabaseConfigured()) {
    return fail("PostgreSQL DATABASE_URL is not configured.");
  }

  const meta = await getRequestMeta();
  const rate = checkRateLimit(`auth:register:${meta.ipAddress}`, 8, 60_000);
  if (!rate.allowed) {
    return fail(`Too many registration attempts. Retry in ${rate.retryAfterSeconds}s.`);
  }

  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "Validation failed.",
      mapZodFieldErrors(parsed.error.issues)
    );
  }

  const emailLower = parsed.data.email.toLowerCase();
  const existingUser = await prisma.user.findUnique({
    where: { email: emailLower },
    select: { id: true },
  });
  if (existingUser) {
    return fail("An account with this email already exists.", {
      email: ["This email is already registered."],
    });
  }

  const slugBase = parsed.data.organizationName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "workspace";
  const slug = `${slugBase}-${Date.now().toString(36)}`;

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: parsed.data.name,
        email: emailLower,
        passwordHash: hashPassword(parsed.data.password),
        passwordUpdatedAt: new Date(),
        lastLoginAt: new Date(),
        status: "ACTIVE",
      },
    });

    const org = await tx.organization.create({
      data: {
        name: parsed.data.organizationName,
        legalName: parsed.data.organizationName,
        slug,
        email: emailLower,
      },
    });

    const workspace = await tx.workspace.create({
      data: {
        organizationId: org.id,
        name: "Default Workspace",
        slug: "default",
      },
    });

    await tx.workspaceSettings.create({ data: { workspaceId: workspace.id } });
    await tx.companyProfile.create({ data: { organizationId: org.id } });
    await tx.billingProfile.create({
      data: {
        organizationId: org.id,
        businessName: parsed.data.organizationName,
        billingEmail: emailLower,
        billingContact: parsed.data.name,
      },
    });
    await tx.securitySettings.create({ data: { organizationId: org.id } });
    await tx.notificationPreference.create({ data: { userId: user.id } });

    const allPermissions = await tx.permission.findMany({ select: { id: true } });
    const adminRole = await tx.role.create({
      data: {
        organizationId: org.id,
        name: "Admin",
        description: "Full organization workspace access.",
        isSystem: true,
      },
    });

    if (allPermissions.length > 0) {
      await tx.rolePermission.createMany({
        data: allPermissions.map((p) => ({
          roleId: adminRole.id,
          permissionId: p.id,
        })),
      });
    }

    const member = await tx.organizationMember.create({
      data: {
        organizationId: org.id,
        userId: user.id,
        department: "Operations",
        status: "ACTIVE",
      },
    });

    await tx.userRole.create({
      data: { memberId: member.id, roleId: adminRole.id },
    });

    const rawToken = generateSecureToken("sess");
    await tx.userSession.create({
      data: {
        userId: user.id,
        tokenHash: sha256Hex(rawToken),
        ipAddress: meta.ipAddress,
        browser: meta.userAgent.slice(0, 64),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    return { organizationId: org.id, rawToken };
  });

  await setSessionCookies(result.rawToken, result.organizationId);
  revalidatePath("/dashboard");
  return ok({ organizationId: result.organizationId });
}

export async function logoutAction(): Promise<void> {
  const ctx = await getSessionContext();
  if (ctx) {
    await prisma.userSession.updateMany({
      where: { id: ctx.sessionId },
      data: { revokedAt: new Date() },
    });
  }
  await clearSessionCookies();
  redirect("/login");
}

