import type {
  MetaCreateTemplatePayload,
  MetaCreateTemplateResponse,
  MetaGraphSendResponse,
  MetaListTemplatesResponse,
  MetaLocationPayload,
  MetaMediaType,
  MetaPhoneNumberInfo,
  MetaWabaAccountInfo,
} from "../meta/meta-whatsapp.types";

export interface WhatsAppSendOutcome {
  configured: boolean;
  metaMessageId?: string;
  error?: string;
  errorCode?: string;
  retryable?: boolean;
}

export interface WhatsAppProviderContract {
  sendText(params: {
    phoneNumberId: string;
    toNormalizedPhone: string;
    body: string;
    replyToMetaMessageId?: string;
  }): Promise<MetaGraphSendResponse>;

  sendTemplate(params: {
    phoneNumberId: string;
    toNormalizedPhone: string;
    templateName: string;
    languageCode: string;
    bodyParameters?: string[];
  }): Promise<MetaGraphSendResponse>;

  sendMedia(params: {
    phoneNumberId: string;
    toNormalizedPhone: string;
    mediaType: MetaMediaType;
    mediaUrl?: string;
    mediaId?: string;
    caption?: string;
    filename?: string;
    replyToMetaMessageId?: string;
  }): Promise<MetaGraphSendResponse>;

  sendLocation(params: {
    phoneNumberId: string;
    toNormalizedPhone: string;
    location: MetaLocationPayload;
    replyToMetaMessageId?: string;
  }): Promise<MetaGraphSendResponse>;

  getPhoneNumberInfo(phoneNumberId: string): Promise<MetaPhoneNumberInfo>;
  getBusinessAccountInfo(wabaId: string): Promise<MetaWabaAccountInfo>;
  createTemplate(
    wabaId: string,
    payload: MetaCreateTemplatePayload
  ): Promise<MetaCreateTemplateResponse>;
  listTemplates(
    wabaId: string,
    nameFilter?: string
  ): Promise<MetaListTemplatesResponse>;
  deleteTemplate(
    wabaId: string,
    params: { name: string; hsmId?: string }
  ): Promise<{ success?: boolean }>;
}
