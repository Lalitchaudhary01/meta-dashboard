import { PrismaClient } from "@prisma/client";

import { hashPassword } from "../lib/auth/encryption";
import {
  ALL_SERVER_PERMISSION_KEYS,
  SERVER_PERMISSION_CATALOG,
} from "../lib/permissions";

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PROD_SEED !== "true") {
    throw new Error(
      "Refusing to run development seed in production without ALLOW_PROD_SEED=true."
    );
  }

  console.log("Seeding ConnectFlow development database...");

  // 1. Upsert granular RBAC permissions across all modules
  const permissionRecords = new Map<string, string>();
  for (const perm of SERVER_PERMISSION_CATALOG) {
    const upserted = await prisma.permission.upsert({
      where: { key: perm.key },
      update: {
        module: perm.module,
        label: perm.label,
        description: perm.description,
        sensitive: perm.sensitive,
      },
      create: {
        key: perm.key,
        module: perm.module,
        label: perm.label,
        description: perm.description,
        sensitive: perm.sensitive,
      },
    });
    permissionRecords.set(upserted.key, upserted.id);
  }

  // 2. Development organization & workspace
  const org = await prisma.organization.upsert({
    where: { slug: "connectflow-dev" },
    update: {},
    create: {
      name: "ConnectFlow Dev Workspace",
      legalName: "ConnectFlow Development Sandbox Inc.",
      slug: "connectflow-dev",
      email: "dev@connectflow.local",
      phone: "+1 (415) 555-0194",
      website: "https://connectflow.local",
      status: "ACTIVE",
    },
  });

  await prisma.companyProfile.upsert({
    where: { organizationId: org.id },
    update: {},
    create: {
      organizationId: org.id,
      businessDescription:
        "Development environment workspace for ConnectFlow WhatsApp Business CRM.",
      address: "548 Market Street, Suite 41200",
      city: "San Francisco",
      state: "California",
      country: "United States",
      postalCode: "94104",
      website: "https://connectflow.local",
    },
  });

  const workspace = await prisma.workspace.upsert({
    where: {
      organizationId_slug: { organizationId: org.id, slug: "default" },
    },
    update: {},
    create: {
      organizationId: org.id,
      name: "Primary Workspace",
      slug: "default",
      timezone: "America/Los_Angeles",
      defaultLanguage: "English (US)",
      defaultCurrency: "USD ($)",
    },
  });

  await prisma.workspaceSettings.upsert({
    where: { workspaceId: workspace.id },
    update: {},
    create: {
      workspaceId: workspace.id,
      theme: "SYSTEM",
      dateFormat: "MMM DD, YYYY",
      timeFormat: "H12",
      defaultCountryCode: "+1",
      defaultLandingPage: "/dashboard",
      compactMode: false,
    },
  });

  await prisma.billingProfile.upsert({
    where: { organizationId: org.id },
    update: {},
    create: {
      organizationId: org.id,
      billingContact: "Aarav Mehta (Dev)",
      businessName: "ConnectFlow Development Sandbox Inc.",
      billingEmail: "billing-dev@connectflow.local",
      address: "548 Market Street, Suite 41200",
      city: "San Francisco",
      state: "California",
      country: "United States",
      postalCode: "94104",
      currency: "USD ($)",
    },
  });

  await prisma.securitySettings.upsert({
    where: { organizationId: org.id },
    update: {},
    create: {
      organizationId: org.id,
      enforceTwoFactor: false,
      sessionTimeout: 10080,
    },
  });

  await prisma.usageAlert.upsert({
    where: {
      organizationId_alertType: {
        organizationId: org.id,
        alertType: "MONTHLY_MESSAGES",
      },
    },
    update: {},
    create: {
      organizationId: org.id,
      threshold: 20000,
      warningPercent: 80,
      emailAlerts: true,
      inAppAlerts: true,
      enabled: true,
    },
  });

  // 3. System Roles (Admin, Manager, Agent, Analyst — intentionally NO Super Admin)
  const roleDefs: Array<{
    name: string;
    description: string;
    keys: readonly string[];
  }> = [
    {
      name: "Admin",
      description:
        "Full organization governance across messaging, RBAC, channels, and developer tools.",
      keys: ALL_SERVER_PERMISSION_KEYS,
    },
    {
      name: "Manager",
      description:
        "Manages campaigns, templates, automation workflows, inbox queues, and reporting.",
      keys: ALL_SERVER_PERMISSION_KEYS.filter(
        (k) =>
          !k.startsWith("team.roles") &&
          !k.startsWith("integrations.api") &&
          !k.startsWith("team.suspend") &&
          !k.startsWith("security.manage")
      ),
    },
    {
      name: "Agent",
      description:
        "Handles assigned WhatsApp Inbox conversations, customer notes, and contact updates.",
      keys: [
        "dashboard.overview.view",
        "inbox.conversations.view",
        "inbox.messages.send",
        "inbox.conversations.assign",
        "inbox.conversations.close",
        "inbox.notes.manage",
        "contacts.view",
        "contacts.create",
        "contacts.edit",
        "groups.view",
        "templates.view",
        "scheduled.view",
      ],
    },
    {
      name: "Analyst",
      description:
        "Read-only visibility into analytics dashboards, campaign funnels, and reports.",
      keys: [
        "dashboard.overview.view",
        "dashboard.analytics.view",
        "analytics.view",
        "reports.analytics.view",
        "reports.export",
        "reports.team.view",
        "campaigns.view",
        "contacts.view",
        "templates.view",
      ],
    },
  ];

  const roleIds = new Map<string, string>();
  for (const def of roleDefs) {
    const existingRole = await prisma.role.findFirst({
      where: { organizationId: org.id, name: def.name },
    });

    const role =
      existingRole ??
      (await prisma.role.create({
        data: {
          organizationId: org.id,
          name: def.name,
          description: def.description,
          isSystem: true,
        },
      }));

    roleIds.set(def.name, role.id);

    for (const key of def.keys) {
      const permId = permissionRecords.get(key);
      if (!permId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
        update: {},
        create: { roleId: role.id, permissionId: permId },
      });
    }
  }

  // 4. Development User & Membership
  const devPassword = process.env.SEED_DEV_PASSWORD ?? "ConnectFlow!2026";
  const adminUser = await prisma.user.upsert({
    where: { email: "aarav@connectflow.io" },
    update: {},
    create: {
      name: "Aarav Mehta (Dev Admin)",
      email: "aarav@connectflow.io",
      emailVerified: new Date(),
      passwordHash: hashPassword(devPassword),
      passwordUpdatedAt: new Date(),
      status: "ACTIVE",
      recoveryEmail: "recovery-dev@connectflow.local",
    },
  });

  const adminMember = await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: { organizationId: org.id, userId: adminUser.id },
    },
    update: {},
    create: {
      organizationId: org.id,
      userId: adminUser.id,
      department: "Operations",
      status: "ACTIVE",
    },
  });

  const adminRoleId = roleIds.get("Admin");
  if (adminRoleId) {
    await prisma.userRole.upsert({
      where: {
        memberId_roleId: { memberId: adminMember.id, roleId: adminRoleId },
      },
      update: {},
      create: { memberId: adminMember.id, roleId: adminRoleId },
    });
  }

  await prisma.notificationPreference.upsert({
    where: { userId: adminUser.id },
    update: {},
    create: {
      userId: adminUser.id,
      emailEnabled: true,
      inAppEnabled: true,
      doNotDisturb: false,
    },
  });

  // 5. Development Contacts (with explicit Consent records — do not assume consent)
  const devContacts = [
    {
      firstName: "Sophia",
      lastName: "Chen",
      fullName: "Sophia Chen",
      countryCode: "+1",
      phoneNumber: "415 555 0101",
      normalizedPhoneNumber: "+14155550101",
      email: "sophia.chen@example.com",
      company: "Northstar Logistics",
      city: "San Francisco",
      country: "United States",
      consent: "OPTED_IN" as const,
      source: "Web Checkout Form (Dev Seed)",
    },
    {
      firstName: "Marcus",
      lastName: "Alvarez",
      fullName: "Marcus Alvarez",
      countryCode: "+1",
      phoneNumber: "312 555 0144",
      normalizedPhoneNumber: "+13125550144",
      email: "marcus.alvarez@example.com",
      company: "Alder & Co",
      city: "Chicago",
      country: "United States",
      consent: "OPTED_IN" as const,
      source: "Inbound WhatsApp Opt-in (Dev Seed)",
    },
    {
      firstName: "Elena",
      lastName: "Petrova",
      fullName: "Elena Petrova",
      countryCode: "+44",
      phoneNumber: "7700 900412",
      normalizedPhoneNumber: "+447700900412",
      email: "elena.p@example.co.uk",
      company: "Harbor Retail",
      city: "London",
      country: "United Kingdom",
      consent: "PENDING" as const,
      source: "Dev CSV Import (No Marketing Consent)",
    },
  ];

  const createdContactIds: string[] = [];
  for (const c of devContacts) {
    const contact = await prisma.contact.upsert({
      where: {
        organizationId_normalizedPhoneNumber: {
          organizationId: org.id,
          normalizedPhoneNumber: c.normalizedPhoneNumber,
        },
      },
      update: {},
      create: {
        organizationId: org.id,
        firstName: c.firstName,
        lastName: c.lastName,
        fullName: c.fullName,
        countryCode: c.countryCode,
        phoneNumber: c.phoneNumber,
        normalizedPhoneNumber: c.normalizedPhoneNumber,
        email: c.email,
        company: c.company,
        city: c.city,
        country: c.country,
        source: c.source,
        status: "QUALIFIED",
        createdById: adminUser.id,
      },
    });
    createdContactIds.push(contact.id);

    const existingConsent = await prisma.contactConsent.findFirst({
      where: { contactId: contact.id, channel: "WHATSAPP" },
    });
    if (!existingConsent) {
      await prisma.contactConsent.create({
        data: {
          contactId: contact.id,
          channel: "WHATSAPP",
          purpose: "marketing_and_utility",
          status: c.consent,
          source: c.source,
          consentedAt: c.consent === "OPTED_IN" ? new Date() : null,
        },
      });
    }
  }

  // 6. Development Groups (Static & Dynamic)
  const vipGroup = await prisma.contactGroup.upsert({
    where: {
      organizationId_name: {
        organizationId: org.id,
        name: "Dev VIP Customers",
      },
    },
    update: {},
    create: {
      organizationId: org.id,
      name: "Dev VIP Customers",
      description: "Development seed static customer group.",
      color: "#16A36A",
      type: "STATIC",
      tags: ["dev-seed", "vip"],
      createdById: adminUser.id,
    },
  });

  if (createdContactIds[0]) {
    await prisma.contactGroupMember.upsert({
      where: {
        groupId_contactId: {
          groupId: vipGroup.id,
          contactId: createdContactIds[0],
        },
      },
      update: {},
      create: {
        groupId: vipGroup.id,
        contactId: createdContactIds[0],
      },
    });
  }

  // 7. Development Message Template (Local Draft — NOT claiming Meta approval)
  const devTemplate = await prisma.messageTemplate.upsert({
    where: {
      organizationId_name_language: {
        organizationId: org.id,
        name: "dev_order_status_update",
        language: "en_US",
      },
    },
    update: {},
    create: {
      organizationId: org.id,
      name: "dev_order_status_update",
      category: "UTILITY",
      language: "en_US",
      headerType: "TEXT",
      headerContent: "Order Update",
      body: "Hi {{1}}, your order {{2}} status has been updated.",
      footer: "ConnectFlow Dev Seed Template",
      status: "DRAFT",
      createdById: adminUser.id,
    },
  });

  // 8. Development Draft Campaign (NOT fake delivered data)
  const existingCamp = await prisma.campaign.findFirst({
    where: { organizationId: org.id, name: "Dev Seed Welcome Draft" },
  });
  if (!existingCamp) {
    await prisma.campaign.create({
      data: {
        organizationId: org.id,
        name: "Dev Seed Welcome Draft",
        description:
          "Development draft campaign linked to dev template. Connect a live WhatsApp account before launching.",
        category: "UTILITY",
        templateId: devTemplate.id,
        status: "DRAFT",
        audienceType: "GROUPS",
        selectedGroupIds: [vipGroup.id],
        createdById: adminUser.id,
      },
    });
  }

  console.log("Development seed complete.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

