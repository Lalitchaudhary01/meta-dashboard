import type { WhatsAppBusinessAccount } from "@/types/admin";

export type WhatsAppRuntimeBadge =
  | "NOT_CONFIGURED"
  | "CONNECTED"
  | "DISCONNECTED"
  | "ERROR";

export interface WhatsAppEnvironmentSummary {
  isConfigured: boolean;
  apiVersionConfigured: boolean;
  apiVersion: string;
  hasAccessToken: boolean;
  hasAppSecret: boolean;
  hasVerifyToken: boolean;
  redisConfigured: boolean;
  webhookCallbackUrl: string;
  missingVariables: string[];
}

export interface WhatsAppAccountWithRuntime extends WhatsAppBusinessAccount {
  hasEncryptedCredential: boolean;
  runtimeStatus: WhatsAppRuntimeBadge;
}

export interface WhatsAppAccountsListResponse {
  accounts: WhatsAppAccountWithRuntime[];
  environment: WhatsAppEnvironmentSummary;
}
