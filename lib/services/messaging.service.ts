import {
  CampaignAudienceType,
  CampaignCategory,
  MessageType,
  Prisma,
} from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { enqueueIdempotentJob, QUEUE_NAMES } from "@/lib/queues";
import { filterEligibleMarketingRecipients } from "@/lib/services/contacts.service";
import {
  sendWhatsAppTemplateMessage,
  sendWhatsAppTextMessage,
} from "@/lib/services/meta-whatsapp.service";
import type { WorkflowNodeItem } from "@/types/modules";

export function isServiceWindowActive(
  lastCustomerMessageAt: Date | null,
  referenceDate = new Date()
): boolean {
  if (!lastCustomerMessageAt) return false;
  const elapsedMs = referenceDate.getTime() - lastCustomerMessageAt.getTime();
  return elapsedMs >= 0 && elapsedMs <= 24 * 60 * 60 * 1000;
}

export async function createOutboundMessage(params: {
  organizationId: string;
  userId: string;
  conversationId: string;
  type: MessageType;
  text: string;
  templateId?: string;
  replyToMessageId?: string;
  attachment?: {
    fileName: string;
    mimeType: string;
    fileSize: number;
    storageKey: string;
    mediaType: "IMAGE" | "VIDEO" | "AUDIO" | "DOCUMENT";
    caption?: string;
  };
}) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: params.conversationId, organizationId: params.organizationId },
    include: { contact: true },
  });

  if (!conversation) {
    throw new Error("Conversation not found in active workspace.");
  }

  const windowOpen = isServiceWindowActive(conversation.lastIncomingMessageAt);
  if (params.type !== "TEMPLATE" && !windowOpen) {
    throw new Error(
      "24-hour customer service window has expired. Send an approved template message to re-open the conversation."
    );
  }

  let templateRecord: { name: string; language: string } | null = null;
  if (params.type === "TEMPLATE") {
    if (!params.templateId) {
      throw new Error("Template selection is required for template messages.");
    }
    const tpl = await prisma.messageTemplate.findFirst({
      where: {
        id: params.templateId,
        organizationId: params.organizationId,
      },
      select: { name: true, language: true, status: true },
    });
    if (!tpl) {
      throw new Error("Selected template was not found.");
    }
    if (tpl.status !== "APPROVED") {
      throw new Error(
        "Only Meta-approved templates can be dispatched outside the 24h session window."
      );
    }
    templateRecord = { name: tpl.name, language: tpl.language };
  }

  const created = await prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({
      data: {
        organizationId: params.organizationId,
        conversationId: conversation.id,
        contactId: conversation.contactId,
        whatsappAccountId: conversation.whatsappAccountId,
        direction: "OUTBOUND",
        type: params.type,
        content: params.text.trim(),
        templateId: params.templateId ?? null,
        replyToMessageId: params.replyToMessageId ?? null,
        status: "QUEUED",
      },
    });

    if (params.attachment) {
      await tx.messageAttachment.create({
        data: {
          messageId: msg.id,
          fileName: params.attachment.fileName,
          mimeType: params.attachment.mimeType,
          fileSize: BigInt(params.attachment.fileSize),
          storageKey: params.attachment.storageKey,
          mediaType: params.attachment.mediaType,
          caption: params.attachment.caption,
        },
      });
    }

    await tx.conversation.update({
      where: { id: conversation.id },
      data: {
        lastMessagePreview: params.text.trim().slice(0, 140),
        lastMessageAt: new Date(),
      },
    });

    return msg;
  });

  // Attempt live Meta Graph API dispatch only if a connected WhatsAppAccount is linked
  if (conversation.whatsappAccountId) {
    const delivery =
      params.type === "TEMPLATE" && templateRecord
        ? await sendWhatsAppTemplateMessage({
            organizationId: params.organizationId,
            whatsappAccountId: conversation.whatsappAccountId,
            toNormalizedPhone: conversation.contact.normalizedPhoneNumber,
            templateName: templateRecord.name,
            languageCode: templateRecord.language,
          })
        : await sendWhatsAppTextMessage({
            organizationId: params.organizationId,
            whatsappAccountId: conversation.whatsappAccountId,
            toNormalizedPhone: conversation.contact.normalizedPhoneNumber,
            body: params.text.trim(),
          });

    if (delivery.configured && !delivery.error) {
      await prisma.message.update({
        where: { id: created.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          metaMessageId: delivery.metaMessageId,
        },
      });
    } else if (delivery.error) {
      await prisma.message.update({
        where: { id: created.id },
        data: {
          status: "FAILED",
          errorMessage: delivery.error,
        },
      });
    }
  }

  return created;
}

export async function createCampaignInDb(params: {
  organizationId: string;
  userId: string;
  name: string;
  description: string;
  category: CampaignCategory;
  internalNotes: string;
  templateId: string;
  selectedContactIds: string[];
  selectedGroupIds: string[];
  variableMappings: Record<string, string>;
  mode: "now" | "later" | "draft";
  scheduledAt?: string;
  timezone: string;
}) {
  const template = await prisma.messageTemplate.findFirst({
    where: {
      id: params.templateId,
      organizationId: params.organizationId,
    },
    select: { id: true, whatsappAccountId: true, status: true },
  });

  if (!template) {
    throw new Error("Selected template was not found in this organization.");
  }

  // Gather candidate contacts from explicit contacts + group memberships
  const groupMembers =
    params.selectedGroupIds.length > 0
      ? await prisma.contactGroupMember.findMany({
          where: {
            groupId: { in: params.selectedGroupIds },
            group: { organizationId: params.organizationId },
          },
          select: { contactId: true },
        })
      : [];

  const candidateIds = Array.from(
    new Set([
      ...params.selectedContactIds,
      ...groupMembers.map((gm) => gm.contactId),
    ])
  );

  const rawContacts =
    candidateIds.length > 0
      ? await prisma.contact.findMany({
          where: {
            organizationId: params.organizationId,
            id: { in: candidateIds },
            deletedAt: null,
          },
          include: {
            consents: {
              where: { channel: "WHATSAPP" },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        })
      : [];

  const shaped = rawContacts.map((c) => {
    const latestConsent = c.consents[0]?.status;
    const optInStatus: "opted_in" | "pending" | "opted_out" =
      latestConsent === "OPTED_IN"
        ? "opted_in"
        : latestConsent === "OPTED_OUT"
          ? "opted_out"
          : "pending";
    return {
      id: c.id,
      normalizedPhoneNumber: c.normalizedPhoneNumber,
      optInStatus,
    };
  });

  const selection = filterEligibleMarketingRecipients(shaped);

  const audienceType: CampaignAudienceType =
    params.selectedGroupIds.length > 0 && params.selectedContactIds.length > 0
      ? "COMBINED"
      : params.selectedGroupIds.length > 0
        ? "GROUPS"
        : "CONTACTS";

  const status =
    params.mode === "later"
      ? "SCHEDULED"
      : params.mode === "now"
        ? "QUEUED"
        : "DRAFT";

  const campaign = await prisma.$transaction(async (tx) => {
    const created = await tx.campaign.create({
      data: {
        organizationId: params.organizationId,
        whatsappAccountId: template.whatsappAccountId,
        name: params.name.trim(),
        description: params.description.trim(),
        internalNotes: params.internalNotes.trim() || null,
        category: params.category,
        templateId: template.id,
        status,
        audienceType,
        selectedGroupIds: params.selectedGroupIds,
        timezone: params.timezone,
        scheduledAt:
          params.mode === "later" && params.scheduledAt
            ? new Date(params.scheduledAt)
            : null,
        createdById: params.userId,
      },
    });

    if (selection.eligible.length > 0) {
      await tx.campaignRecipient.createMany({
        data: selection.eligible.map((rec) => ({
          campaignId: created.id,
          contactId: rec.id,
          phoneNumber: rec.normalizedPhoneNumber,
          status: "QUEUED",
        })),
        skipDuplicates: true,
      });
    }

    const mappingEntries = Object.entries(params.variableMappings);
    if (mappingEntries.length > 0) {
      await tx.campaignVariableMapping.createMany({
        data: mappingEntries.map(([variableKey, sourceField]) => ({
          campaignId: created.id,
          variableKey,
          sourceField,
        })),
      });
    }

    await tx.campaignAnalytics.create({
      data: {
        campaignId: created.id,
        totalTargeted: selection.eligible.length,
      },
    });

    await tx.campaignEvent.create({
      data: {
        campaignId: created.id,
        title: `Campaign ${status.toLowerCase()}`,
        description: `${selection.eligible.length} opted-in recipient(s) selected (${selection.excludedOptOutCount + selection.excludedPendingCount} excluded due to missing marketing consent).`,
      },
    });

    return created;
  });

  if (params.mode === "now") {
    await enqueueIdempotentJob(
      QUEUE_NAMES.CAMPAIGNS,
      "process-campaign",
      { campaignId: campaign.id, organizationId: params.organizationId },
      `campaign:${campaign.id}`
    );
  }

  return campaign;
}

export function validateWorkflowNodesForActivation(
  nodes: readonly WorkflowNodeItem[]
): { valid: boolean; reason?: string } {
  if (nodes.length < 2) {
    return {
      valid: false,
      reason: "Workflow must have at least one Trigger node and one Action node.",
    };
  }

  const triggers = nodes.filter((n) => n.kind === "trigger");
  const actions = nodes.filter((n) => n.kind === "action");
  if (triggers.length === 0) {
    return { valid: false, reason: "Workflow requires at least one Trigger node." };
  }
  if (actions.length === 0) {
    return { valid: false, reason: "Workflow requires at least one Action node." };
  }

  for (const node of nodes) {
    if (!node.title.trim() || !node.subtype.trim()) {
      return {
        valid: false,
        reason: `Node "${node.id}" is missing a title or subtype configuration.`,
      };
    }
  }

  return { valid: true };
}

export async function saveWorkflowNodesInDb(params: {
  organizationId: string;
  workflowId: string;
  nodes: readonly WorkflowNodeItem[];
}) {
  const workflow = await prisma.workflow.findFirst({
    where: { id: params.workflowId, organizationId: params.organizationId },
    select: { id: true, status: true },
  });

  if (!workflow) {
    throw new Error("Workflow not found in active organization.");
  }

  if (workflow.status === "ACTIVE") {
    const check = validateWorkflowNodesForActivation(params.nodes);
    if (!check.valid) {
      throw new Error(check.reason ?? "Invalid workflow node graph.");
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.workflowConnection.deleteMany({
      where: { workflowId: workflow.id },
    });
    await tx.workflowNode.deleteMany({
      where: { workflowId: workflow.id },
    });

    const createdNodes: string[] = [];
    for (let idx = 0; idx < params.nodes.length; idx++) {
      const node = params.nodes[idx];
      const dbNode = await tx.workflowNode.create({
        data: {
          workflowId: workflow.id,
          nodeId: node.id,
          type:
            node.kind === "trigger"
              ? "TRIGGER"
              : node.kind === "condition"
                ? "CONDITION"
                : node.kind === "delay"
                  ? "DELAY"
                  : "ACTION",
          title: node.title,
          subtype: node.subtype,
          configuration: {
            configSummary: node.configSummary,
            params: node.params,
          } as Prisma.InputJsonValue,
          position: { x: 0, y: idx * 110 } as Prisma.InputJsonValue,
        },
        select: { id: true },
      });
      createdNodes.push(dbNode.id);
    }

    for (let i = 0; i < createdNodes.length - 1; i++) {
      await tx.workflowConnection.create({
        data: {
          workflowId: workflow.id,
          sourceNodeId: createdNodes[i],
          targetNodeId: createdNodes[i + 1],
          configuration: {},
        },
      });
    }
  });
}

