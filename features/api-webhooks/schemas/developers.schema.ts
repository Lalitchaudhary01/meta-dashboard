import { z } from "zod";
import { isSafePublicHttpsUrl } from "@/lib/security/url-safety";
import {
  ALL_CONNECTFLOW_API_SCOPES,
  ALL_WEBHOOK_EVENT_IDS,
} from "../constants/webhook-events";

export const apiKeyExpirationEnum = z.enum(["30_days", "90_days", "1_year", "never"]);

export const apiScopeSchema = z
  .string()
  .trim()
  .refine(
    (s) => ALL_CONNECTFLOW_API_SCOPES.includes(s),
    "Invalid or unsupported API scope"
  );

export const createApiKeySchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Key name must be at least 3 characters")
    .max(80, "Key name must not exceed 80 characters"),
  expiration: apiKeyExpirationEnum,
  description: z.string().trim().max(240).optional(),
  permissions: z
    .array(apiScopeSchema)
    .min(1, "Select at least one API permission scope")
    .max(20),
});

export const rotateApiKeySchema = z.object({
  id: z.string().uuid("Invalid API key ID"),
  expiration: apiKeyExpirationEnum.optional(),
});

export const apiKeyIdSchema = z.object({
  id: z.string().uuid("Invalid API key ID"),
});

export const listApiKeysSchema = z.object({
  status: z.enum(["ALL", "ACTIVE", "REVOKED", "EXPIRED"]).optional().default("ALL"),
  search: z.string().trim().max(80).optional().default(""),
});

export const safeWebhookUrlSchema = z
  .string()
  .trim()
  .url("Enter a valid https:// endpoint URL")
  .max(512, "Webhook URL is too long")
  .refine(
    (u) => isSafePublicHttpsUrl(u),
    "Endpoint URL must use public HTTPS and cannot target localhost, private IPs, or internal metadata endpoints"
  );

export const webhookEventNameSchema = z
  .string()
  .trim()
  .refine(
    (ev) => (ALL_WEBHOOK_EVENT_IDS as readonly string[]).includes(ev),
    "Unsupported webhook event type"
  );

export const webhookFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Webhook name must be at least 3 characters")
    .max(80),
  endpointUrl: safeWebhookUrlSchema,
  enabled: z.boolean(),
});

export const createWebhookEndpointSchema = webhookFormSchema.extend({
  events: z
    .array(webhookEventNameSchema)
    .min(1, "Select at least one webhook event subscription")
    .max(30),
});

export const updateWebhookEndpointSchema = z.object({
  id: z.string().uuid("Invalid webhook ID"),
  name: z.string().trim().min(3).max(80).optional(),
  endpointUrl: safeWebhookUrlSchema.optional(),
  enabled: z.boolean().optional(),
  events: z.array(webhookEventNameSchema).min(1).max(30).optional(),
});

export const updateWebhookEventsSchema = z.object({
  id: z.string().uuid("Invalid webhook ID"),
  events: z
    .array(webhookEventNameSchema)
    .min(1, "Select at least one webhook event subscription")
    .max(30),
});

export const webhookIdSchema = z.object({
  id: z.string().uuid("Invalid webhook ID"),
});

export const listWebhooksSchema = z.object({
  status: z.enum(["ALL", "ENABLED", "DISABLED"]).optional().default("ALL"),
  search: z.string().trim().max(80).optional().default(""),
});

export const listWebhookDeliveriesSchema = z.object({
  webhookId: z.string().uuid().optional(),
  status: z.enum(["ALL", "PENDING", "SUCCESS", "FAILED"]).optional().default("ALL"),
  deadLetterOnly: z.boolean().optional().default(false),
  page: z.number().int().min(1).max(500).optional().default(1),
  pageSize: z.number().int().min(1).max(100).optional().default(25),
});

export const deliveryIdSchema = z.object({
  deliveryId: z.string().uuid("Invalid webhook delivery ID"),
});

export const testWebhookSchema = z.object({
  id: z.string().uuid("Invalid webhook ID"),
  eventType: webhookEventNameSchema.optional().default("webhook.test"),
});

export type CreateApiKeyValues = z.infer<typeof createApiKeySchema>;
export type WebhookFormValues = z.infer<typeof webhookFormSchema>;
export type CreateWebhookEndpointInput = z.infer<typeof createWebhookEndpointSchema>;
export type UpdateWebhookEndpointInput = z.infer<typeof updateWebhookEndpointSchema>;
