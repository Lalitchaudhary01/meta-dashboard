export type MetaMediaType = "image" | "video" | "audio" | "document";

export interface MetaGraphSendResponse {
  messaging_product: "whatsapp";
  contacts?: Array<{ input: string; wa_id: string }>;
  messages?: Array<{ id: string; message_status?: string }>;
}

export interface MetaPhoneNumberInfo {
  id: string;
  display_phone_number?: string;
  verified_name?: string;
  quality_rating?: "GREEN" | "YELLOW" | "RED" | "UNKNOWN" | string;
  messaging_limit_tier?: string;
  code_verification_status?: string;
  platform_type?: string;
  throughput?: { level?: string };
}

export interface MetaWabaAccountInfo {
  id: string;
  name?: string;
  currency?: string;
  timezone_id?: string;
  message_template_namespace?: string;
}

export interface MetaLocationPayload {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
}

export interface MetaWebhookPayload {
  object?: string;
  entry?: MetaWebhookEntry[];
}

export interface MetaWebhookEntry {
  id: string; // WABA ID
  changes?: Array<{
    field?: string;
    value?: {
      messaging_product?: string;
      metadata?: {
        display_phone_number?: string;
        phone_number_id?: string;
      };
      contacts?: Array<{
        wa_id?: string;
        profile?: { name?: string };
      }>;
      statuses?: MetaWebhookStatusEvent[];
      messages?: MetaWebhookInboundMessage[];
    };
  }>;
}

export interface MetaWebhookStatusEvent {
  id: string; // Meta wamid
  status: "sent" | "delivered" | "read" | "failed" | string;
  timestamp?: string;
  recipient_id?: string;
  errors?: Array<{
    code?: number;
    title?: string;
    message?: string;
    error_data?: { details?: string };
  }>;
}

export interface MetaWebhookInboundMessage {
  id: string; // Meta wamid
  from: string;
  timestamp?: string;
  type:
    | "text"
    | "image"
    | "video"
    | "audio"
    | "document"
    | "location"
    | "interactive"
    | "button"
    | string;
  context?: { id?: string; from?: string };
  text?: { body?: string };
  image?: { id?: string; mime_type?: string; sha256?: string; caption?: string };
  video?: { id?: string; mime_type?: string; sha256?: string; caption?: string };
  audio?: { id?: string; mime_type?: string; sha256?: string };
  document?: {
    id?: string;
    mime_type?: string;
    sha256?: string;
    filename?: string;
    caption?: string;
  };
  location?: {
    latitude: number;
    longitude: number;
    name?: string;
    address?: string;
  };
  button?: { text?: string; payload?: string };
  interactive?: {
    type?: string;
    button_reply?: { id?: string; title?: string };
    list_reply?: { id?: string; title?: string; description?: string };
  };
}

export interface MetaTemplateButtonPayload {
  type: "QUICK_REPLY" | "URL" | "PHONE_NUMBER";
  text: string;
  url?: string;
  phone_number?: string;
}

export interface MetaTemplateComponentPayload {
  type: "HEADER" | "BODY" | "FOOTER" | "BUTTONS";
  format?: "TEXT" | "IMAGE" | "VIDEO" | "DOCUMENT";
  text?: string;
  example?: {
    header_text?: string[];
    header_handle?: string[];
    body_text?: string[][];
  };
  buttons?: MetaTemplateButtonPayload[];
}

export interface MetaCreateTemplatePayload {
  name: string;
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION";
  language: string;
  allow_category_change?: boolean;
  components: MetaTemplateComponentPayload[];
}

export interface MetaCreateTemplateResponse {
  id: string;
  status?: string;
  category?: string;
}

export interface MetaRemoteTemplate {
  id: string;
  name: string;
  category: string;
  language: string;
  status: string;
  rejected_reason?: string;
  components?: Array<Record<string, unknown>>;
}

export interface MetaListTemplatesResponse {
  data?: MetaRemoteTemplate[];
}
