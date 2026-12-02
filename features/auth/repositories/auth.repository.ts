import { prisma } from "@/lib/prisma";
import { provisionDefaultOrganizationRoles } from "@/server/services/rbac-bootstrap.service";

export const PASSWORD_RESET_PREFIX = "pwreset:";

export async function findUserForLogin(email: string) {
  return prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    include: {
      memberships: {
        where: {
          status: "ACTIVE",
          organization: { status: "ACTIVE" },
        },
        orderBy: { joinedAt: "asc" },
        include: {
          organization: {
            include: {
              securitySettings: { select: { sessionTimeout: true } },
            },
          },
        },
      },
    },
  });
}

export async function findUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    include: {
      memberships: {
        where: { status: "ACTIVE" },
        orderBy: { joinedAt: "asc" },
        take: 1,
        select: { organizationId: true },
      },
    },
  });
}

export async function createLoginSessionRecord(params: {
  userId: string;
  tokenHash: string;
  ipAddress: string;
  userAgent: string;
  expiresAt: Date;
}) {
  await prisma.$transaction([
    prisma.userSession.create({
      data: {
        userId: params.userId,
        tokenHash: params.tokenHash,
        ipAddress: params.ipAddress,
        browser: params.userAgent.slice(0, 64),
        expiresAt: params.expiresAt,
      },
    }),
    prisma.user.update({
      where: { id: params.userId },
      data: { lastLoginAt: new Date() },
    }),
  ]);
}

export async function registerOrganizationWithAdmin(params: {
  name: string;
  organizationName: string;
  slug: string;
  email: string;
  passwordHash: string;
  sessionTokenHash: string;
  ipAddress: string;
  userAgent: string;
  sessionExpiresAt: Date;
}) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: params.name,
        email: params.email,
        passwordHash: params.passwordHash,
        passwordUpdatedAt: new Date(),
        lastLoginAt: new Date(),
        status: "ACTIVE",
      },
    });

    const org = await tx.organization.create({
      data: {
        name: params.organizationName,
        legalName: params.organizationName,
        slug: params.slug,
        email: params.email,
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
        businessName: params.organizationName,
        billingEmail: params.email,
        billingContact: params.name,
      },
    });
    await tx.securitySettings.create({ data: { organizationId: org.id } });
    await tx.notificationPreference.create({ data: { userId: user.id } });

    const { adminRoleId } = await provisionDefaultOrganizationRoles(tx, org.id);

    const member = await tx.organizationMember.create({
      data: {
        organizationId: org.id,
        userId: user.id,
        department: "Operations",
        status: "ACTIVE",
        lastActiveAt: new Date(),
      },
    });

    await tx.userRole.create({
      data: { memberId: member.id, roleId: adminRoleId },
    });

    await tx.userSession.create({
      data: {
        userId: user.id,
        tokenHash: params.sessionTokenHash,
        ipAddress: params.ipAddress,
        browser: params.userAgent.slice(0, 64),
        expiresAt: params.sessionExpiresAt,
      },
    });

    return {
      userId: user.id,
      organizationId: org.id,
      workspaceId: workspace.id,
    };
  });
}

export async function storePasswordResetToken(params: {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}) {
  const identifier = `${PASSWORD_RESET_PREFIX}${params.userId}`;
  await prisma.$transaction([
    prisma.verificationToken.deleteMany({
      where: { identifier },
    }),
    prisma.verificationToken.create({
      data: {
        identifier,
        token: params.tokenHash,
        expires: params.expiresAt,
      },
    }),
  ]);
}

export async function findPasswordResetRecord(tokenHash: string) {
  return prisma.verificationToken.findUnique({
    where: { token: tokenHash },
  });
}

export async function consumePasswordResetAndRevokeSessions(params: {
  userId: string;
  tokenHash: string;
  passwordHash: string;
}) {
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: params.userId },
      data: {
        passwordHash: params.passwordHash,
        passwordUpdatedAt: now,
      },
    }),
    prisma.verificationToken.deleteMany({
      where: {
        OR: [
          { token: params.tokenHash },
          { identifier: `${PASSWORD_RESET_PREFIX}${params.userId}` },
        ],
      },
    }),
    prisma.userSession.updateMany({
      where: { userId: params.userId, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);
}

export async function revokeUserSessionById(sessionId: string) {
  await prisma.userSession.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

