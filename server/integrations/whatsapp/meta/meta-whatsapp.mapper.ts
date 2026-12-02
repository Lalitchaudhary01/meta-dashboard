import type {
  AttachmentMediaType,
  MessageType,
  TemplateCategory,
  TemplateStatus,
} from "@prisma/client";
import type {
  MetaCreateTemplatePayload,
  MetaLocationPayload,
  MetaMediaType,
  MetaTemplateButtonPayload,
  MetaTemplateComponentPayload,
  MetaWebhookInboundMessage,
} from "./meta-whatsapp.types";

export function stripLeadingPlus(phoneE164: string): string {
  return phoneE164.replace(/[^\d]/g, "");
}

export function buildTextMessagePayload(params: {
  toNormalizedPhone: string;
  body: string;
  replyToMetaMessageId?: string;
  previewUrl?: boolean;
}): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: stripLeadingPlus(params.toNormalizedPhone),
    type: "text",
    text: {
      preview_url: Boolean(params.previewUrl),
      body: params.body,
    },
  };
  if (params.replyToMetaMessageId) {
    payload.context = { message_id: params.replyToMetaMessageId };
  }
  return payload;
}

export function buildTemplateMessagePayload(params: {
  toNormalizedPhone: string;
  templateName: string;
  languageCode: string;
  bodyParameters?: string[];
}): Record<string, unknown> {
  const components =
    params.bodyParameters && params.bodyParameters.length > 0
      ? [
          {
            type: "body",
            parameters: params.bodyParameters.map((text) => ({
              type: "text",
              text,
            })),
          },
        ]
      : [];

  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: stripLeadingPlus(params.toNormalizedPhone),
    type: "template",
    template: {
      name: params.templateName,
      language: { code: params.languageCode },
      components,
    },
  };
}

export function buildMediaMessagePayload(params: {
  toNormalizedPhone: string;
  mediaType: MetaMediaType;
  mediaUrl?: string;
  mediaId?: string;
  caption?: string;
  filename?: string;
  replyToMetaMessageId?: string;
}): Record<string, unknown> {
  const mediaObject: Record<string, string> = {};
  if (params.mediaId) {
    mediaObject.id = params.mediaId;
  } else if (params.mediaUrl) {
    mediaObject.link = params.mediaUrl;
  }

  if (params.caption && params.mediaType !== "audio") {
    mediaObject.caption = params.caption;
  }
  if (params.filename && params.mediaType === "document") {
    mediaObject.filename = params.filename;
  }

  const payload: Record<string, unknown> = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: stripLeadingPlus(params.toNormalizedPhone),
    type: params.mediaType,
    [params.mediaType]: mediaObject,
  };
  if (params.replyToMetaMessageId) {
    payload.context = { message_id: params.replyToMetaMessageId };
  }
  return payload;
}

export function buildLocationMessagePayload(params: {
  toNormalizedPhone: string;
  location: MetaLocationPayload;
  replyToMetaMessageId?: string;
}): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: stripLeadingPlus(params.toNormalizedPhone),
    type: "location",
    location: {
      latitude: params.location.latitude,
      longitude: params.location.longitude,
      ...(params.location.name ? { name: params.location.name } : {}),
      ...(params.location.address ? { address: params.location.address } : {}),
    },
  };
  if (params.replyToMetaMessageId) {
    payload.context = { message_id: params.replyToMetaMessageId };
  }
  return payload;
}

export function mapInboundWebhookMessage(msg: MetaWebhookInboundMessage): {
  type: MessageType;
  content: string;
  interactivePayload?: Record<string, unknown>;
  attachment?: {
    fileName: string;
    mimeType: string;
    storageKey: string;
    mediaType: AttachmentMediaType;
    caption?: string;
  };
} {
  switch (msg.type) {
    case "text":
      return {
        type: "TEXT",
        content: msg.text?.body?.trim() || "[Empty text message]",
      };
    case "image":
      return {
        type: "IMAGE",
        content: msg.image?.caption?.trim() || "[Image attachment]",
        attachment: msg.image?.id
          ? {
              fileName: `image-${msg.image.id}.jpg`,
              mimeType: msg.image.mime_type ?? "image/jpeg",
              storageKey: `meta-media:${msg.image.id}`,
              mediaType: "IMAGE",
              caption: msg.image.caption,
            }
          : undefined,
      };
    case "video":
      return {
        type: "VIDEO",
        content: msg.video?.caption?.trim() || "[Video attachment]",
        attachment: msg.video?.id
          ? {
              fileName: `video-${msg.video.id}.mp4`,
              mimeType: msg.video.mime_type ?? "video/mp4",
              storageKey: `meta-media:${msg.video.id}`,
              mediaType: "VIDEO",
              caption: msg.video.caption,
            }
          : undefined,
      };
    case "audio":
      return {
        type: "AUDIO",
        content: "[Voice / Audio message]",
        attachment: msg.audio?.id
          ? {
              fileName: `audio-${msg.audio.id}.ogg`,
              mimeType: msg.audio.mime_type ?? "audio/ogg",
              storageKey: `meta-media:${msg.audio.id}`,
              mediaType: "AUDIO",
            }
          : undefined,
      };
    case "document":
      return {
        type: "DOCUMENT",
        content:
          msg.document?.caption?.trim() ||
          msg.document?.filename ||
          "[Document attachment]",
        attachment: msg.document?.id
          ? {
              fileName: msg.document.filename ?? `doc-${msg.document.id}`,
              mimeType: msg.document.mime_type ?? "application/pdf",
              storageKey: `meta-media:${msg.document.id}`,
              mediaType: "DOCUMENT",
              caption: msg.document.caption,
            }
          : undefined,
      };
    case "location":
      return {
        type: "LOCATION",
        content: msg.location
          ? `${msg.location.name ?? "Pinned Location"} (${msg.location.latitude}, ${msg.location.longitude})`
          : "[Location]",
        interactivePayload: msg.location
          ? (msg.location as unknown as Record<string, unknown>)
          : undefined,
      };
    case "interactive":
      return {
        type: "INTERACTIVE",
        content:
          msg.interactive?.button_reply?.title ??
          msg.interactive?.list_reply?.title ??
          "[Interactive reply]",
        interactivePayload: msg.interactive
          ? (msg.interactive as unknown as Record<string, unknown>)
          : undefined,
      };
    case "button":
      return {
        type: "INTERACTIVE",
        content: msg.button?.text || "[Quick reply button]",
      };
    default:
      return {
        type: "TEXT",
        content: `[Unsupported ${msg.type} message]`,
      };
  }
}

export function mapMetaQualityToPrisma(
  rating?: string
): "HIGH" | "MEDIUM" | "LOW" | "UNRATED" {
  switch (rating?.toUpperCase()) {
    case "GREEN":
      return "HIGH";
    case "YELLOW":
      return "MEDIUM";
    case "RED":
      return "LOW";
    default:
      return "UNRATED";
  }
}

const LANGUAGE_LABEL_TO_META_CODE: Record<string, string> = {
  "English (US)": "en_US",
  "English (UK)": "en_GB",
  "English (IN)": "en_IN",
  Spanish: "es",
  Arabic: "ar",
  Hindi: "hi",
  French: "fr",
  German: "de",
  Portuguese: "pt_BR",
};

export function mapMetaLanguageCode(language: string): string {
  const trimmed = language.trim();
  return LANGUAGE_LABEL_TO_META_CODE[trimmed] ?? trimmed;
}

export function mapMetaTemplateStatusToPrisma(status?: string): TemplateStatus {
  switch (status?.toUpperCase()) {
    case "APPROVED":
      return "APPROVED";
    case "REJECTED":
      return "REJECTED";
    case "PAUSED":
    case "LIMIT_EXCEEDED":
      return "PAUSED";
    case "DISABLED":
    case "PENDING_DELETION":
    case "DELETED":
      return "DISABLED";
    case "PENDING":
    case "IN_APPEAL":
    default:
      return "PENDING";
  }
}

export function mapMetaTemplateCategoryToPrisma(
  category?: string
): TemplateCategory {
  switch (category?.toUpperCase()) {
    case "MARKETING":
      return "MARKETING";
    case "AUTHENTICATION":
      return "AUTHENTICATION";
    default:
      return "UTILITY";
  }
}

export function buildMetaTemplatePayload(params: {
  name: string;
  category: TemplateCategory;
  language: string;
  headerType: "NONE" | "TEXT" | "IMAGE" | "VIDEO" | "DOCUMENT";
  headerContent?: string | null;
  body: string;
  footer?: string | null;
  sampleValues?: Record<string, string>;
  buttons?: Array<{
    type: "QUICK_REPLY" | "URL" | "PHONE_NUMBER";
    label: string;
    value?: string;
  }>;
}): MetaCreateTemplatePayload {
  const components: MetaTemplateComponentPayload[] = [];

  if (params.headerType === "TEXT" && params.headerContent?.trim()) {
    components.push({
      type: "HEADER",
      format: "TEXT",
      text: params.headerContent.trim(),
    });
  } else if (
    params.headerType === "IMAGE" ||
    params.headerType === "VIDEO" ||
    params.headerType === "DOCUMENT"
  ) {
    components.push({
      type: "HEADER",
      format: params.headerType,
      ...(params.headerContent?.trim()
        ? { example: { header_handle: [params.headerContent.trim()] } }
        : {}),
    });
  }

  const varNums = Array.from(
    new Set(
      Array.from(params.body.matchAll(/\{\{(\d+)\}\}/g)).map((m) => m[1])
    )
  ).sort((a, b) => Number(a) - Number(b));

  const orderedSamples = varNums.map(
    (num) => params.sampleValues?.[num]?.trim() || `sample_${num}`
  );

  components.push({
    type: "BODY",
    text: params.body,
    ...(orderedSamples.length > 0
      ? { example: { body_text: [orderedSamples] } }
      : {}),
  });

  if (params.footer?.trim()) {
    components.push({
      type: "FOOTER",
      text: params.footer.trim(),
    });
  }

  if (params.buttons && params.buttons.length > 0) {
    const mappedButtons: MetaTemplateButtonPayload[] = params.buttons.map(
      (btn) => {
        if (btn.type === "URL") {
          return {
            type: "URL",
            text: btn.label.trim(),
            url: btn.value?.trim(),
          };
        }
        if (btn.type === "PHONE_NUMBER") {
          return {
            type: "PHONE_NUMBER",
            text: btn.label.trim(),
            phone_number: btn.value?.trim(),
          };
        }
        return {
          type: "QUICK_REPLY",
          text: btn.label.trim(),
        };
      }
    );
    components.push({
      type: "BUTTONS",
      buttons: mappedButtons,
    });
  }

  return {
    name: params.name,
    category: params.category,
    language: mapMetaLanguageCode(params.language),
    allow_category_change: true,
    components,
  };
}
