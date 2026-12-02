import { prisma } from "@/lib/prisma";
import { isAdminRoleName } from "@/lib/permissions";
import { provisionDefaultOrganizationRoles } from "@/server/services/rbac-bootstrap.service";

export async function createOrganizationForExistingUser(params: {
  userId: string;
  userName: string;
  userEmail: string;
  name: string;
  legalName?: string;
  email: string;
  phone?: string;
  website?: string;
  slug: string;
}) {
  return prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: {
        name: params.name,
        legalName: params.legalName || params.name,
        slug: params.slug,
        email: params.email,
        phone: params.phone || null,
        website: params.website || null,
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
        businessName: params.legalName || params.name,
        billingEmail: params.email,
        billingContact: params.userName,
      },
    });
    await tx.securitySettings.create({ data: { organizationId: org.id } });

    const { adminRoleId } = await provisionDefaultOrganizationRoles(tx, org.id);

    const member = await tx.organizationMember.create({
      data: {
        organizationId: org.id,
        userId: params.userId,
        department: "Operations",
        status: "ACTIVE",
        lastActiveAt: new Date(),
      },
    });

    await tx.userRole.create({
      data: {
        memberId: member.id,
        roleId: adminRoleId,
      },
    });

    return {
      organizationId: org.id,
      workspaceId: workspace.id,
      name: org.name,
      slug: org.slug,
    };
  });
}

export async function listUserActiveOrganizations(userId: string) {
  return prisma.organizationMember.findMany({
    where: {
      userId,
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    },
    orderBy: { joinedAt: "asc" },
    include: {
      organization: {
        include: {
          workspaces: {
            orderBy: { createdAt: "asc" },
            take: 1,
          },
        },
      },
      userRoles: {
        include: { role: { select: { name: true } } },
      },
    },
  });
}

export async function findActiveMembershipForOrg(
  userId: string,
  organizationId: string
) {
  return prisma.organizationMember.findFirst({
    where: {
      userId,
      organizationId,
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    },
    select: {
      id: true,
      organizationId: true,
      organization: {
        select: {
          name: true,
          securitySettings: { select: { sessionTimeout: true } },
        },
      },
    },
  });
}

export async function countActiveAdminMembersExcluding(
  organizationId: string,
  excludedMemberId: string
): Promise<number> {
  const activeMembers = await prisma.organizationMember.findMany({
    where: {
      organizationId,
      status: "ACTIVE",
      id: { not: excludedMemberId },
    },
    include: {
      userRoles: { include: { role: { select: { name: true } } } },
    },
  });

  return activeMembers.filter((m) =>
    m.userRoles.some((ur) => isAdminRoleName(ur.role.name))
  ).length;
}

export async function findInvitationByTokenHash(tokenHash: string) {
  return prisma.invitation.findUnique({
    where: { tokenHash },
    include: {
      organization: { select: { id: true, name: true, status: true } },
      role: { select: { id: true, name: true, organizationId: true } },
    },
  });
}

export async function findOrganizationMembersScoped(organizationId: string) {
  return prisma.organizationMember.findMany({
    where: { organizationId },
    orderBy: { joinedAt: "asc" },
    include: {
      user: { select: { id: true, name: true, email: true, status: true } },
      userRoles: { include: { role: { select: { id: true, name: true } } } },
    },
  });
}

