import {
  Prisma,
  TemplateCategory,
  TemplateHeaderType,
  TemplateStatus,
} from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { GetTemplatesQueryInput } from "../schemas/template.schema";
import type { TemplateButtonDTO } from "../types/template.types";

const templateFullInclude = {
  variables: true,
  components: true,
  analytics: true,
} satisfies Prisma.MessageTemplateInclude;

export type TemplateFullRow = Prisma.MessageTemplateGetPayload<{
  include: typeof templateFullInclude;
}>;

export async function listTemplatesPaginated(
  organizationId: string,
  filters: GetTemplatesQueryInput
) {
  const where: Prisma.MessageTemplateWhereInput = { organizationId };

  if (filters.category !== "ALL") {
    where.category = filters.category as TemplateCategory;
  }
  if (filters.status !== "ALL") {
    where.status = filters.status as TemplateStatus;
  }
  if (filters.language !== "ALL") {
    where.OR = [
      { language: filters.language },
      { language: { contains: filters.language, mode: "insensitive" } },
    ];
  }
  if (filters.search) {
    const searchFilter: Prisma.MessageTemplateWhereInput[] = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { body: { contains: filters.search, mode: "insensitive" } },
    ];
    if (where.OR) {
      where.AND = [{ OR: where.OR }, { OR: searchFilter }];
      delete where.OR;
    } else {
      where.OR = searchFilter;
    }
  }

  const skip = (filters.page - 1) * filters.pageSize;

  const [rows, totalCount, groupedCounts] = await Promise.all([
    prisma.messageTemplate.findMany({
      where,
      skip,
      take: filters.pageSize,
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      include: templateFullInclude,
    }),
    prisma.messageTemplate.count({ where }),
    prisma.messageTemplate.groupBy({
      by: ["status"],
      where: { organizationId },
      _count: { _all: true },
    }),
  ]);

  const countsMap = new Map<TemplateStatus, number>();
  let totalAll = 0;
  for (const row of groupedCounts) {
    countsMap.set(row.status, row._count._all);
    totalAll += row._count._all;
  }

  return {
    rows,
    totalCount,
    statusCounts: {
      total: totalAll,
      draft: countsMap.get("DRAFT") ?? 0,
      pending: countsMap.get("PENDING") ?? 0,
      approved: countsMap.get("APPROVED") ?? 0,
      rejected: countsMap.get("REJECTED") ?? 0,
      paused: countsMap.get("PAUSED") ?? 0,
      disabled: countsMap.get("DISABLED") ?? 0,
    },
  };
}

export async function findTemplateByIdForOrg(
  organizationId: string,
  id: string
): Promise<TemplateFullRow | null> {
  return prisma.messageTemplate.findFirst({
    where: { id, organizationId },
    include: templateFullInclude,
  });
}

export async function findTemplateByNameLanguage(
  organizationId: string,
  name: string,
  language: string,
  excludeId?: string
) {
  return prisma.messageTemplate.findFirst({
    where: {
      organizationId,
      name,
      language,
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { id: true, name: true },
  });
}

export async function listExistingTemplateNames(
  organizationId: string,
  prefix: string
): Promise<string[]> {
  const rows = await prisma.messageTemplate.findMany({
    where: { organizationId, name: { startsWith: prefix } },
    select: { name: true },
  });
  return rows.map((r) => r.name);
}

function buildComponentsCreateData(params: {
  headerType: TemplateHeaderType;
  headerContent: string | null;
  body: string;
  footer: string | null;
  buttons: TemplateButtonDTO[];
}) {
  const components: Array<{ type: string; payload: Prisma.InputJsonValue }> = [];
  if (params.headerType !== "NONE") {
    components.push({
      type: "HEADER",
      payload: {
        format: params.headerType,
        text: params.headerContent ?? "",
      },
    });
  }
  components.push({
    type: "BODY",
    payload: { text: params.body },
  });
  if (params.footer) {
    components.push({
      type: "FOOTER",
      payload: { text: params.footer },
    });
  }
  if (params.buttons.length > 0) {
    components.push({
      type: "BUTTONS",
      payload: params.buttons as unknown as Prisma.InputJsonValue,
    });
  }
  return components;
}

export async function createTemplateRecord(params: {
  organizationId: string;
  whatsappAccountId?: string | null;
  createdById: string;
  name: string;
  category: TemplateCategory;
  language: string;
  headerType: TemplateHeaderType;
  headerContent: string | null;
  body: string;
  footer: string | null;
  buttons: TemplateButtonDTO[];
  variables: Array<{ key: string; sampleValue: string }>;
  estimatedCostPerMessage: number;
  status?: TemplateStatus;
  metaTemplateId?: string | null;
  rejectionReason?: string | null;
}): Promise<TemplateFullRow> {
  const componentsData = buildComponentsCreateData({
    headerType: params.headerType,
    headerContent: params.headerContent,
    body: params.body,
    footer: params.footer,
    buttons: params.buttons,
  });

  return prisma.$transaction(async (tx) => {
    const created = await tx.messageTemplate.create({
      data: {
        organizationId: params.organizationId,
        whatsappAccountId: params.whatsappAccountId ?? null,
        createdById: params.createdById,
        name: params.name,
        category: params.category,
        language: params.language,
        headerType: params.headerType,
        headerContent: params.headerContent,
        body: params.body,
        footer: params.footer,
        buttons: params.buttons as unknown as Prisma.InputJsonValue,
        status: params.status ?? "DRAFT",
        metaTemplateId: params.metaTemplateId ?? null,
        rejectionReason: params.rejectionReason ?? null,
        estimatedCostPerMessage: new Prisma.Decimal(params.estimatedCostPerMessage),
        ...(params.variables.length > 0
          ? {
              variables: {
                createMany: {
                  data: params.variables.map((v) => ({
                    key: v.key,
                    sampleValue: v.sampleValue,
                  })),
                },
              },
            }
          : {}),
        ...(componentsData.length > 0
          ? {
              components: {
                createMany: {
                  data: componentsData,
                },
              },
            }
          : {}),
      },
      include: templateFullInclude,
    });

    return created;
  });
}

export async function updateTemplateRecord(params: {
  organizationId: string;
  id: string;
  name: string;
  category: TemplateCategory;
  language: string;
  headerType: TemplateHeaderType;
  headerContent: string | null;
  body: string;
  footer: string | null;
  buttons: TemplateButtonDTO[];
  variables: Array<{ key: string; sampleValue: string }>;
  estimatedCostPerMessage: number;
  whatsappAccountId?: string | null;
  status: TemplateStatus;
}): Promise<TemplateFullRow> {
  const componentsData = buildComponentsCreateData({
    headerType: params.headerType,
    headerContent: params.headerContent,
    body: params.body,
    footer: params.footer,
    buttons: params.buttons,
  });

  return prisma.$transaction(async (tx) => {
    await tx.templateVariable.deleteMany({ where: { templateId: params.id } });
    await tx.templateComponent.deleteMany({ where: { templateId: params.id } });

    return tx.messageTemplate.update({
      where: { id: params.id },
      data: {
        name: params.name,
        category: params.category,
        language: params.language,
        headerType: params.headerType,
        headerContent: params.headerContent,
        body: params.body,
        footer: params.footer,
        buttons: params.buttons as unknown as Prisma.InputJsonValue,
        estimatedCostPerMessage: new Prisma.Decimal(
          params.estimatedCostPerMessage
        ),
        whatsappAccountId: params.whatsappAccountId ?? null,
        status: params.status,
        rejectionReason: null,
        ...(params.variables.length > 0
          ? {
              variables: {
                createMany: {
                  data: params.variables.map((v) => ({
                    key: v.key,
                    sampleValue: v.sampleValue,
                  })),
                },
              },
            }
          : {}),
        ...(componentsData.length > 0
          ? {
              components: {
                createMany: {
                  data: componentsData,
                },
              },
            }
          : {}),
      },
      include: templateFullInclude,
    });
  });
}

export async function deleteTemplateRecord(
  organizationId: string,
  id: string
): Promise<boolean> {
  const deleted = await prisma.messageTemplate.deleteMany({
    where: { id, organizationId },
  });
  return deleted.count > 0;
}

export async function markTemplateSubmittedToMeta(params: {
  id: string;
  metaTemplateId: string;
  status: TemplateStatus;
  whatsappAccountId?: string;
}): Promise<TemplateFullRow> {
  return prisma.messageTemplate.update({
    where: { id: params.id },
    data: {
      metaTemplateId: params.metaTemplateId,
      status: params.status,
      metaApprovalStatus: params.status,
      rejectionReason: null,
      ...(params.whatsappAccountId
        ? { whatsappAccountId: params.whatsappAccountId }
        : {}),
    },
    include: templateFullInclude,
  });
}

export async function countTemplatesByCategory(organizationId: string) {
  const grouped = await prisma.messageTemplate.groupBy({
    by: ["category"],
    where: { organizationId },
    _count: { _all: true },
  });
  const map = new Map<TemplateCategory, number>();
  for (const row of grouped) {
    map.set(row.category, row._count._all);
  }
  return map;
}
