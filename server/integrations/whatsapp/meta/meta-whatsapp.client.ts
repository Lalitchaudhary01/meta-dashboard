import { resolveGraphRuntimeConfig } from "./meta-whatsapp.config";
import {
  classifyMetaHttpFailure,
  MetaWhatsAppError,
} from "./meta-whatsapp.errors";
import {
  buildLocationMessagePayload,
  buildMediaMessagePayload,
  buildTemplateMessagePayload,
  buildTextMessagePayload,
} from "./meta-whatsapp.mapper";
import type {
  MetaCreateTemplatePayload,
  MetaCreateTemplateResponse,
  MetaGraphSendResponse,
  MetaListTemplatesResponse,
  MetaLocationPayload,
  MetaMediaType,
  MetaPhoneNumberInfo,
  MetaWabaAccountInfo,
} from "./meta-whatsapp.types";

export interface MetaClientOptions {
  accessToken?: string;
  apiVersion?: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxTransientRetries?: number;
  fetchImpl?: typeof fetch;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MetaWhatsAppClient {
  private readonly options: MetaClientOptions;

  constructor(options: MetaClientOptions = {}) {
    this.options = options;
  }

  private async request<T>(params: {
    path: string;
    method?: "GET" | "POST" | "DELETE";
    body?: Record<string, unknown>;
  }): Promise<T> {
    const runtime = resolveGraphRuntimeConfig({
      accessToken: this.options.accessToken,
      apiVersion: this.options.apiVersion,
      baseUrl: this.options.baseUrl,
      timeoutMs: this.options.timeoutMs,
    });

    const url = `${runtime.baseUrl}/${runtime.apiVersion}/${params.path.replace(/^\/+/, "")}`;
    const maxRetries = this.options.maxTransientRetries ?? 2;
    const fetchFn = this.options.fetchImpl ?? fetch;

    let attempt = 0;
    while (true) {
      attempt += 1;
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => {
        controller.abort();
      }, runtime.timeoutMs);

      try {
        const response = await fetchFn(url, {
          method: params.method ?? "POST",
          headers: {
            Authorization: `Bearer ${runtime.accessToken}`,
            "Content-Type": "application/json",
          },
          body: params.body ? JSON.stringify(params.body) : undefined,
          signal: controller.signal,
        });

        clearTimeout(timeoutHandle);

        const parsedBody = (await response.json().catch(() => ({}))) as Record<
          string,
          unknown
        >;

        if (response.ok) {
          return parsedBody as unknown as T;
        }

        const classified = classifyMetaHttpFailure(response.status, parsedBody);
        if (classified.retryable && attempt <= maxRetries) {
          await sleep(250 * Math.pow(2, attempt - 1));
          continue;
        }
        throw classified;
      } catch (err) {
        clearTimeout(timeoutHandle);

        if (err instanceof MetaWhatsAppError) {
          throw err;
        }

        const isAbort =
          err instanceof Error && err.name === "AbortError";
        const transientErr = new MetaWhatsAppError({
          message: isAbort
            ? `Meta Cloud API request timed out after ${runtime.timeoutMs}ms`
            : err instanceof Error
              ? err.message
              : "Network error communicating with Meta Cloud API",
          category: "TRANSIENT",
          statusCode: isAbort ? 504 : 502,
          retryable: true,
        });

        if (attempt <= maxRetries) {
          await sleep(250 * Math.pow(2, attempt - 1));
          continue;
        }
        throw transientErr;
      }
    }
  }

  public async sendTextMessage(params: {
    phoneNumberId: string;
    toNormalizedPhone: string;
    body: string;
    replyToMetaMessageId?: string;
    previewUrl?: boolean;
  }): Promise<MetaGraphSendResponse> {
    return this.request<MetaGraphSendResponse>({
      path: `${params.phoneNumberId}/messages`,
      body: buildTextMessagePayload(params),
    });
  }

  public async sendTemplateMessage(params: {
    phoneNumberId: string;
    toNormalizedPhone: string;
    templateName: string;
    languageCode: string;
    bodyParameters?: string[];
  }): Promise<MetaGraphSendResponse> {
    return this.request<MetaGraphSendResponse>({
      path: `${params.phoneNumberId}/messages`,
      body: buildTemplateMessagePayload(params),
    });
  }

  public async sendMediaMessage(params: {
    phoneNumberId: string;
    toNormalizedPhone: string;
    mediaType: MetaMediaType;
    mediaUrl?: string;
    mediaId?: string;
    caption?: string;
    filename?: string;
    replyToMetaMessageId?: string;
  }): Promise<MetaGraphSendResponse> {
    return this.request<MetaGraphSendResponse>({
      path: `${params.phoneNumberId}/messages`,
      body: buildMediaMessagePayload(params),
    });
  }

  public async sendLocationMessage(params: {
    phoneNumberId: string;
    toNormalizedPhone: string;
    location: MetaLocationPayload;
    replyToMetaMessageId?: string;
  }): Promise<MetaGraphSendResponse> {
    return this.request<MetaGraphSendResponse>({
      path: `${params.phoneNumberId}/messages`,
      body: buildLocationMessagePayload(params),
    });
  }

  public async getPhoneNumberInfo(
    phoneNumberId: string
  ): Promise<MetaPhoneNumberInfo> {
    return this.request<MetaPhoneNumberInfo>({
      path: `${phoneNumberId}?fields=id,display_phone_number,verified_name,quality_rating,messaging_limit_tier,code_verification_status`,
      method: "GET",
    });
  }

  public async getBusinessAccountInfo(
    wabaId: string
  ): Promise<MetaWabaAccountInfo> {
    return this.request<MetaWabaAccountInfo>({
      path: `${wabaId}?fields=id,name,currency,timezone_id,message_template_namespace`,
      method: "GET",
    });
  }

  public async listMessageTemplates(
    wabaId: string,
    nameFilter?: string
  ): Promise<MetaListTemplatesResponse> {
    const query = new URLSearchParams({
      fields: "id,name,category,language,status,rejected_reason,components",
      limit: "100",
    });
    if (nameFilter?.trim()) {
      query.set("name", nameFilter.trim());
    }
    return this.request<MetaListTemplatesResponse>({
      path: `${wabaId}/message_templates?${query.toString()}`,
      method: "GET",
    });
  }

  public async createMessageTemplate(
    wabaId: string,
    payload: MetaCreateTemplatePayload
  ): Promise<MetaCreateTemplateResponse> {
    return this.request<MetaCreateTemplateResponse>({
      path: `${wabaId}/message_templates`,
      method: "POST",
      body: payload as unknown as Record<string, unknown>,
    });
  }

  public async deleteMessageTemplate(
    wabaId: string,
    params: { name: string; hsmId?: string }
  ): Promise<{ success?: boolean }> {
    const query = new URLSearchParams({ name: params.name });
    if (params.hsmId?.trim()) {
      query.set("hsm_id", params.hsmId.trim());
    }
    return this.request<{ success?: boolean }>({
      path: `${wabaId}/message_templates?${query.toString()}`,
      method: "DELETE",
    });
  }
}
