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

export interface ConnectTestAccountResult {
  id: string;
  status: string;
  businessName: string;
  portfolioId: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  alreadyRegistered: boolean;
  error?: string;
}
