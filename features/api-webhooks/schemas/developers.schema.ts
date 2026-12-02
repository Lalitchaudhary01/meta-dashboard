import { z } from "zod";

export const createApiKeySchema = z.object({
  name: z.string().trim().min(3, "Key name must be at least 3 characters"),
  expiration: z.enum(["30_days", "90_days", "1_year", "never"]),
  description: z.string().trim().max(200),
  permissions: z.array(z.string()).min(1, "Select at least one permission"),
});

export const webhookFormSchema = z.object({
  name: z.string().trim().min(3, "Webhook name must be at least 3 characters"),
  endpointUrl: z
    .string()
    .trim()
    .url("Enter a valid https:// endpoint URL")
    .refine((u) => u.startsWith("https://"), "Endpoint URL must use HTTPS"),
  enabled: z.boolean(),
});

export type CreateApiKeyValues = z.infer<typeof createApiKeySchema>;
export type WebhookFormValues = z.infer<typeof webhookFormSchema>;

