import assert from "node:assert/strict";
import { createHmac, randomBytes, scryptSync } from "node:crypto";
import test from "node:test";

import {
  decryptSecret,
  encryptSecret,
  generateSecureToken,
  hashPassword,
  sha256Hex,
  verifyHmacSha256Signature,
  verifyPassword,
} from "../lib/auth/encryption";
import {
  clampSessionTimeoutMinutes,
  signSessionCookieValue,
  verifySignedSessionCookie,
} from "../lib/auth/session-cookie";
import {
  isPrivateOrReservedHost,
  isSafeLogoDataUrlOrHttps,
  isSafePublicHttpsUrl,
  resolveSafeSameOriginRedirectUrl,
  validateWhatsAppMediaAttachment,
} from "../lib/security/url-safety";
import {
  createApiKeySchema,
  createWebhookEndpointSchema,
  updateWebhookEventsSchema,
  webhookFormSchema,
} from "../features/api-webhooks/schemas/developers.schema";
import {
  buildSystemActorPermissionsForApiKey,
  formatMaskedApiKeyPrefix,
  resolveApiKeyExpiryDate,
  resolveApiKeyStatus,
} from "../features/api-webhooks/services/api-key.service";
import {
  calculateWebhookRetryDelayMs,
  classifyWebhookResponseStatus,
  signConnectFlowWebhookPayload,
  verifyConnectFlowWebhookSignature,
} from "../features/api-webhooks/services/webhook-dispatcher.service";
import { CONNECTFLOW_WEBHOOK_EVENT_CATALOG } from "../features/api-webhooks/constants/webhook-events";
import { buildConnectFlowOpenApiSpec } from "../app/api/v1/openapi.json/route";
import { checkRateLimitDistributed } from "../server/middleware/rate-limit";
import { isSameOriginHost } from "../lib/auth/session";
import { validateRuntimeEnvironment } from "../lib/config/env";
import { sanitizeLogMeta } from "../lib/observability/logger";
import {
  DEFAULT_ROLE_DEFINITIONS,
  SYSTEM_ROLE_NAMES,
  hasPermission,
  isAdminRoleName,
  isDisallowedRoleName,
  preventsSelfAdminLockout,
} from "../lib/permissions/rbac";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "../features/auth/schemas/auth.schema";
import { isPasswordResetTokenUsable } from "../features/auth/services/auth.service";
import {
  acceptInvitationSchema,
  createOrganizationSchema,
  switchOrganizationSchema,
} from "../features/organizations/schemas/organization.schema";
import { canAssignTargetRole } from "../features/organizations/services/organization.service";
import { checkRateLimit } from "../server/middleware/rate-limit";
import { filterEligibleMarketingRecipients } from "../features/contacts/services/consent.helpers";
import {
  buildContactsCsv,
  filterAndSortContacts,
  parseCsvText,
  validateCsvImportRows,
} from "../features/contacts/services/contact.client.service";
import {
  bulkDeleteContactsSchema,
  createContactInputSchema,
  getContactsQuerySchema,
  importContactsInputSchema,
  MAX_CSV_IMPORT_BYTES,
  MAX_CSV_IMPORT_ROWS,
  updateContactInputSchema,
} from "../features/contacts/schemas/contact.schema";
import { validateImportPayloadLimits } from "../features/contacts/services/contact.server.service";
import { mapPrismaContactToDto } from "../features/contacts/repositories/contact.repository";
import {
  addContactsToGroupSchema,
  createGroupInputSchema,
  removeContactsFromGroupSchema,
  updateGroupInputSchema,
} from "../features/contact-groups/schemas/group.schema";
import {
  buildGroupsCsv,
  resolveGroupMembers,
} from "../features/contact-groups/services/group.client.service";
import { normalizePhoneE164 } from "../server/integrations/meta-whatsapp.service";
import { isServiceWindowActive } from "../features/inbox/services/service-window.helpers";
import { validateWorkflowNodesForActivation } from "../features/automation/services/workflow.helpers";
import {
  getWhatsAppEnvStatus,
  isValidGraphApiVersion,
  resolveGraphRuntimeConfig,
} from "../server/integrations/whatsapp/meta/meta-whatsapp.config";
import { MetaWhatsAppClient } from "../server/integrations/whatsapp/meta/meta-whatsapp.client";
import { MetaWhatsAppError } from "../server/integrations/whatsapp/meta/meta-whatsapp.errors";
import {
  buildLocationMessagePayload,
  buildMediaMessagePayload,
  buildTemplateMessagePayload,
  buildTextMessagePayload,
  mapInboundWebhookMessage,
} from "../server/integrations/whatsapp/meta/meta-whatsapp.mapper";
import {
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
} from "../server/integrations/whatsapp/services/whatsapp-api.service";
import {
  isValidMessageStatusTransition,
  parseProviderUnixTimestamp,
  splitCountryAndPhone,
} from "../server/integrations/whatsapp/services/inbound-webhook.service";
import { createWhatsAppAccountSchema } from "../features/whatsapp-accounts/schemas/whatsapp-account.schema";
import {
  sendMediaMessageSchema,
  sendTemplateMessageSchema,
  sendTextMessageSchema,
} from "../features/whatsapp-messaging/schemas/messaging.schema";
import { assignConversationSchema } from "../features/conversations/schemas/conversation.schema";
import {
  createTemplateSchema,
  getTemplatesQuerySchema,
  updateTemplateSchema,
} from "../features/templates/schemas/template.schema";
import {
  extractTemplateVariables,
  validateSequentialVariables,
  validateTemplateButtons,
} from "../features/templates/services/template.client.service";
import {
  buildMetaTemplatePayload,
  mapMetaLanguageCode,
  mapMetaTemplateStatusToPrisma,
} from "../server/integrations/whatsapp/meta/meta-whatsapp.mapper";
import { renderManagedTemplateBody } from "../lib/utils/template-render";
import {
  createCampaignInputSchema,
  getCampaignRecipientsQuerySchema,
  getCampaignsQuerySchema,
  scheduleCampaignInputSchema,
} from "../features/campaigns/schemas/campaign.schema";
import {
  calculateCampaignAnalyticsMetrics,
  evaluateCampaignAudience,
  isTemplateCompatibleWithAccount,
  resolveRecipientTemplateParameters,
  validateScheduleDateTime,
} from "../features/campaigns/services/campaign.helpers";
import { isValidCampaignRecipientTransition } from "../server/queue/campaign-execution.service";
import {
  createScheduledMessageInputSchema,
  updateScheduledMessageInputSchema,
} from "../features/scheduled-messages/schemas/scheduled.schema";
import {
  formatUtcInTimezone,
  isValidIanaTimezone,
  localDateTimeInTimezoneToUtc,
} from "../features/scheduled-messages/services/timezone.helpers";
import { isValidScheduledStatusTransition } from "../server/queue/scheduled-execution.service";
import {
  createWorkflowInputSchema,
  testWorkflowInputSchema,
} from "../features/automation/schemas/automation.schema";
import {
  MAX_EXECUTIONS_PER_ORG_PER_HOUR,
  MAX_WORKFLOW_DEPTH,
  canDispatchWorkflowEvent,
  evaluateWorkflowConditionNode,
  normalizeTriggerType,
  parseWaitDurationMs,
  simulateWorkflowDryRun,
} from "../server/queue/workflow-execution.service";
import {
  analyticsRangeQuerySchema,
  exportReportInputSchema,
  getReportDataQuerySchema,
} from "../features/analytics/schemas/analytics.schema";
import {
  enumerateDateKeys,
  resolveDateRangeBounds,
} from "../features/analytics/services/date-range.helpers";
import {
  computeAutomationRates,
  computeCampaignMetricRates,
  computeConversationLatencies,
  computeMessageMetrics,
} from "../features/analytics/services/analytics.metrics";
import {
  generateCsvExport,
  generateExcelXmlExport,
  sanitizeSpreadsheetCell,
} from "../features/analytics/services/export.service";
import {
  DEFAULT_CONFIGURABLE_PLANS,
  PLAN_TIER_RANK,
} from "../features/billing/constants/plans.constants";
import {
  billingInfoSchema,
  createCheckoutSessionSchema,
} from "../features/billing/schemas/billing.schema";
import {
  buildVerifiedInvoiceHtmlDocument,
  calculateInvoiceTaxBreakdown,
} from "../features/billing/services/invoice.service";
import {
  evaluateQuotaUtilization,
  isSubscriptionEntitled,
} from "../features/billing/services/usage-enforcement.service";
import {
  getPaymentProviderConfig,
  normalizePaymentWebhookPayload,
  verifyRazorpayWebhookSignature,
  verifyStripeWebhookSignature,
} from "../server/integrations/payments";
import { NextRequest } from "next/server";
import {
  handleWhatsAppTestPost,
  redactWhatsAppSecrets,
} from "../server/integrations/whatsapp/services/whatsapp-test.service";
import {
  resolveAccountCredentials,
  resolveWebhookTargetAccount,
} from "../server/integrations/whatsapp";
import { resolveEffectiveOutboundAccountId } from "../server/queue/processors";
import {
  connectConfiguredTestAccountForSession,
  createWhatsAppAccountForSession,
  updateWhatsAppAccountForSession,
} from "../features/whatsapp-accounts/services/whatsapp-account.server.service";
import { crmActions, hydrateCrmStoreFromServer } from "../lib/crm-store";
import type { AuthSessionContext } from "../lib/auth";

const TEST_AES_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

test("Authentication: bcrypt password hashing verifies valid passwords, rejects mismatches, and supports legacy scrypt", () => {
  const hash = hashPassword("StrongPass!2026");
  assert.ok(hash.startsWith("$2"));
  assert.notEqual(hash, "StrongPass!2026");
  assert.equal(verifyPassword("StrongPass!2026", hash), true);
  assert.equal(verifyPassword("WrongPass!2026", hash), false);
  assert.equal(verifyPassword("StrongPass!2026", "invalid-format"), false);

  // Backward compatibility check for pre-Phase-2 scrypt hashes
  const salt = randomBytes(16).toString("hex");
  const legacyHash = `scrypt:${salt}:${scryptSync("LegacyPass!2026", salt, 64).toString("hex")}`;
  assert.equal(verifyPassword("LegacyPass!2026", legacyHash), true);
  assert.equal(verifyPassword("WrongPass", legacyHash), false);
});

test("Session security: HMAC signed session cookies reject tampered values and clamp timeouts", () => {
  const prevSecret = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = "test-auth-secret-minimum-32-characters-long";

  try {
    const raw = generateSecureToken("sess");
    const signed = signSessionCookieValue(raw);
    assert.equal(verifySignedSessionCookie(signed), raw);
    assert.equal(verifySignedSessionCookie(`${raw}.tampered_sig`), null);
    assert.equal(verifySignedSessionCookie("malformed"), null);

    assert.equal(clampSessionTimeoutMinutes(5), 15);
    assert.equal(clampSessionTimeoutMinutes(60), 60);
    assert.equal(clampSessionTimeoutMinutes(999999), 60 * 24 * 30);
    assert.equal(clampSessionTimeoutMinutes(null), 60 * 24 * 7);
  } finally {
    process.env.AUTH_SECRET = prevSecret;
  }
});

test("CSRF / Origin guard: accepts same-origin requests and blocks cross-origin mutations", () => {
  assert.equal(isSameOriginHost("https://app.connectflow.io", "app.connectflow.io"), true);
  assert.equal(isSameOriginHost("https://evil.example.com", "app.connectflow.io"), false);
  assert.equal(isSameOriginHost("not-a-valid-url", "app.connectflow.io"), false);
  assert.equal(isSameOriginHost(null, "app.connectflow.io"), true);
});

test("Password reset tokens: enforces pwreset prefix and expiration timestamp", () => {
  const now = new Date("2026-12-02T12:00:00Z");
  assert.equal(
    isPasswordResetTokenUsable(
      { identifier: "pwreset:user-123", expires: new Date("2026-12-02T12:15:00Z") },
      now
    ),
    true
  );
  assert.equal(
    isPasswordResetTokenUsable(
      { identifier: "pwreset:user-123", expires: new Date("2026-12-02T11:59:00Z") },
      now
    ),
    false
  );
  assert.equal(
    isPasswordResetTokenUsable(
      { identifier: "other:user-123", expires: new Date("2026-12-02T12:30:00Z") },
      now
    ),
    false
  );
  assert.equal(isPasswordResetTokenUsable(null, now), false);
});

test("Auth & Organization validation schemas enforce strong passwords, matching confirmation, and valid UUIDs", () => {
  assert.equal(loginSchema.safeParse({ email: "a@b.com", password: "x" }).success, true);
  assert.equal(forgotPasswordSchema.safeParse({ email: "bad-email" }).success, false);

  assert.equal(
    registerSchema.safeParse({
      name: "Aarav",
      organizationName: "Acme",
      email: "aarav@acme.io",
      password: "weak",
    }).success,
    false
  );

  assert.equal(
    resetPasswordSchema.safeParse({
      token: "rst_token_123456789012345",
      password: "StrongPass!2026",
      confirmPassword: "DifferentPass!2026",
    }).success,
    false
  );

  assert.equal(
    resetPasswordSchema.safeParse({
      token: "rst_token_123456789012345",
      password: "StrongPass!2026",
      confirmPassword: "StrongPass!2026",
    }).success,
    true
  );

  assert.equal(
    createOrganizationSchema.safeParse({ name: "Acme Support" }).success,
    true
  );
  assert.equal(
    switchOrganizationSchema.safeParse({ organizationId: "not-a-uuid" }).success,
    false
  );
  assert.equal(
    acceptInvitationSchema.safeParse({ token: "inv_token_123456789012345" }).success,
    true
  );
});

test("Privilege escalation guard: only ADMIN can assign ADMIN role", () => {
  assert.equal(
    canAssignTargetRole({ actorRoleNames: ["ADMIN"], targetRoleName: "ADMIN" }),
    true
  );
  assert.equal(
    canAssignTargetRole({ actorRoleNames: ["MANAGER"], targetRoleName: "ADMIN" }),
    false
  );
  assert.equal(
    canAssignTargetRole({ actorRoleNames: ["MANAGER"], targetRoleName: "AGENT" }),
    true
  );
});

test("Secret encryption: AES-256-GCM roundtrips secrets with unique IVs and detects tampering", () => {
  const secret = "EAA_live_meta_token_example_99182";
  const cipher1 = encryptSecret(secret, TEST_AES_KEY);
  const cipher2 = encryptSecret(secret, TEST_AES_KEY);

  assert.notEqual(cipher1, cipher2, "Each encryption must use a fresh random IV");
  assert.equal(decryptSecret(cipher1, TEST_AES_KEY), secret);
  assert.equal(decryptSecret(cipher2, TEST_AES_KEY), secret);

  const tampered = `${cipher1.slice(0, -2)}AA`;
  assert.throws(() => decryptSecret(tampered, TEST_AES_KEY));
});

test("API Key hashing & Webhook HMAC-SHA256 signature verification", () => {
  const rawKey = generateSecureToken("cf_live");
  assert.ok(rawKey.startsWith("cf_live_"));
  assert.equal(sha256Hex(rawKey).length, 64);

  const body = JSON.stringify({ event: "message.delivered", id: "wamid.123" });
  const webhookSecret = "whsec_test_secret_12345";
  const validSig = `sha256=${createHmac("sha256", webhookSecret).update(body).digest("hex")}`;

  assert.equal(verifyHmacSha256Signature(body, validSig, webhookSecret), true);
  assert.equal(
    verifyHmacSha256Signature(body, "sha256=deadbeef", webhookSecret),
    false
  );
  assert.equal(verifyHmacSha256Signature(body, null, webhookSecret), false);
});

test("RBAC & Permissions: provisions 4 roles without SUPER_ADMIN and enforces privilege boundaries", () => {
  assert.deepEqual([...SYSTEM_ROLE_NAMES], ["ADMIN", "MANAGER", "AGENT", "ANALYST"]);
  assert.equal(
    DEFAULT_ROLE_DEFINITIONS.some((r) => isDisallowedRoleName(r.name)),
    false
  );

  const agentRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "AGENT")!;
  const analystRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ANALYST")!;
  const managerRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "MANAGER")!;
  const adminRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ADMIN")!;

  assert.equal(hasPermission(analystRole.permissions, "reports.analytics.view"), true);
  assert.equal(hasPermission(analystRole.permissions, "inbox.messages.send"), false);
  assert.equal(hasPermission(agentRole.permissions, "inbox.messages.send"), true);
  assert.equal(hasPermission(agentRole.permissions, "team.roles.manage"), false);
  assert.equal(hasPermission(managerRole.permissions, "team.roles.manage"), false);
  assert.equal(hasPermission(adminRole.permissions, "team.roles.manage"), true);
  assert.equal(hasPermission(adminRole.permissions, "settings.workspace.manage"), true);

  assert.equal(isAdminRoleName("ADMIN"), true);
  assert.equal(isAdminRoleName("Admin"), true);
  assert.equal(isAdminRoleName("MANAGER"), false);

  assert.equal(isDisallowedRoleName("SUPER_ADMIN"), true);
  assert.equal(isDisallowedRoleName("Super Admin"), true);
  assert.equal(isDisallowedRoleName("super   admin"), true);
  assert.equal(isDisallowedRoleName("Support Lead"), false);

  assert.equal(
    preventsSelfAdminLockout("ADMIN", [
      "team.view",
      "team.roles.manage",
      "dashboard.overview.view",
    ]),
    true
  );
  assert.equal(
    preventsSelfAdminLockout("ADMIN", ["dashboard.overview.view"]),
    false
  );
  assert.equal(preventsSelfAdminLockout("AGENT", ["inbox.view"]), true);
});

test("Contacts: E.164 normalization prevents formatting-based duplicate phones", () => {
  const p1 = normalizePhoneE164("+1", "(415) 555-0194");
  const p2 = normalizePhoneE164("+1", "4155550194");
  const p3 = normalizePhoneE164("+1", "+1 415 555 0194");

  assert.equal(p1, "+14155550194");
  assert.equal(p2, "+14155550194");
  assert.equal(p3, "+14155550194");
});

test("Consent enforcement & Campaign recipient selection deduplicates phones and excludes non-opted-in contacts", () => {
  const candidates = [
    {
      id: "c1",
      normalizedPhoneNumber: "+14155550101",
      optInStatus: "opted_in" as const,
    },
    {
      id: "c2",
      normalizedPhoneNumber: "+14155550101",
      optInStatus: "opted_in" as const,
    },
    {
      id: "c3",
      normalizedPhoneNumber: "+14155550102",
      optInStatus: "opted_out" as const,
    },
    {
      id: "c4",
      normalizedPhoneNumber: "+14155550103",
      optInStatus: "pending" as const,
    },
    {
      id: "c5",
      normalizedPhoneNumber: "+14155550104",
      optInStatus: "opted_in" as const,
    },
  ];

  const result = filterEligibleMarketingRecipients(candidates);
  assert.equal(result.eligible.length, 2);
  assert.deepEqual(
    result.eligible.map((c) => c.id),
    ["c1", "c5"]
  );
  assert.equal(result.deduplicatedCount, 1);
  assert.equal(result.excludedOptOutCount, 1);
  assert.equal(result.excludedPendingCount, 1);
});

test("Messaging: 24-hour customer service window check enforces WhatsApp session window rules", () => {
  const now = new Date("2026-12-02T12:00:00Z");
  const within24h = new Date("2026-12-02T01:00:00Z");
  const expired = new Date("2026-12-01T10:00:00Z");

  assert.equal(isServiceWindowActive(within24h, now), true);
  assert.equal(isServiceWindowActive(expired, now), false);
  assert.equal(isServiceWindowActive(null, now), false);
});

test("Automation: Workflow activation validation rejects incomplete graphs", () => {
  assert.equal(validateWorkflowNodesForActivation([]).valid, false);
  assert.equal(
    validateWorkflowNodesForActivation([
      {
        id: "n1",
        kind: "trigger",
        title: "Incoming Message",
        subtype: "Incoming WhatsApp Message",
        configSummary: "Any reply",
        params: {},
      },
    ]).valid,
    false
  );
  assert.equal(
    validateWorkflowNodesForActivation([
      {
        id: "n1",
        kind: "trigger",
        title: "Incoming Message",
        subtype: "Incoming WhatsApp Message",
        configSummary: "Any reply",
        params: {},
      },
      {
        id: "n2",
        kind: "action",
        title: "Send Welcome",
        subtype: "Send Template Message",
        configSummary: "welcome_tpl",
        params: { template: "welcome_tpl" },
      },
    ]).valid,
    true
  );
});

test("Rate limiter enforces sliding request cap", () => {
  const key = `test:${Date.now()}`;
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
  const third = checkRateLimit(key, 2, 60_000);
  assert.equal(third.allowed, false);
  assert.ok(third.retryAfterSeconds >= 1);
});

test("Contacts schemas & DTO sanitization: validates inputs, phone/email, and strips internal Prisma columns", () => {
  const validContact = createContactInputSchema.safeParse({
    name: "Priya Nair",
    countryCode: "+91",
    phone: "9845012345",
    email: "priya@acme.in",
    company: "Acme Corp",
    city: "Bengaluru",
    country: "India",
    tagsText: "VIP, Enterprise",
    groupIds: [],
    optInStatus: "opted_in",
    optInSource: "Web Signup",
    notes: "Key buyer",
  });
  assert.equal(validContact.success, true);

  const invalidEmail = createContactInputSchema.safeParse({
    name: "Priya Nair",
    countryCode: "+91",
    phone: "9845012345",
    email: "not-an-email",
    company: "",
    city: "",
    country: "",
    tagsText: "",
    groupIds: [],
    optInStatus: "pending",
    optInSource: "Manual",
    notes: "",
  });
  assert.equal(invalidEmail.success, false);

  assert.equal(
    updateContactInputSchema.safeParse({
      id: "550e8400-e29b-41d4-a716-446655440000",
      name: "Updated Name",
      leadStatus: "qualified",
    }).success,
    true
  );
  assert.equal(
    bulkDeleteContactsSchema.safeParse({ contactIds: ["bad-uuid"] }).success,
    false
  );
  assert.equal(getContactsQuerySchema.safeParse({ page: 1, pageSize: 8 }).success, true);

  const dto = mapPrismaContactToDto({
    id: "550e8400-e29b-41d4-a716-446655440000",
    organizationId: "org-secret-id",
    firstName: "Priya",
    lastName: "Nair",
    fullName: "Priya Nair",
    countryCode: "+91",
    phoneNumber: "9845012345",
    normalizedPhoneNumber: "+919845012345",
    email: "priya@acme.in",
    company: "Acme",
    country: "India",
    city: "Bengaluru",
    source: "Manual",
    status: "QUALIFIED",
    lastInteractionAt: null,
    createdById: "user-1",
    createdAt: new Date("2026-12-01T10:00:00Z"),
    updatedAt: new Date("2026-12-02T10:00:00Z"),
    deletedAt: null,
    tagAssignments: [],
    groupMemberships: [],
    consents: [],
    notes: [],
  });
  assert.equal("organizationId" in dto, false);
  assert.equal("deletedAt" in dto, false);
  assert.equal(dto.leadStatus, "qualified");
  assert.equal(dto.optInStatus, "pending");
});

test("Contacts search, filter, sort, and CSV import/export enforce limits and duplicate detection", () => {
  const sampleContacts = [
    {
      id: "c1",
      name: "Aarav Shah",
      countryCode: "+91",
      phone: "9820111222",
      email: "aarav@alpha.io",
      company: "Alpha",
      city: "Mumbai",
      country: "India",
      tags: ["VIP"],
      groupIds: ["g1"],
      optInStatus: "opted_in" as const,
      optInSource: "Web",
      optInUpdatedAt: "2026-12-01",
      leadStatus: "customer" as const,
      createdAt: "2026-12-01",
      lastInteractionAt: "2026-12-02",
      notes: [],
      activities: [],
    },
    {
      id: "c2",
      name: "Zoya Khan",
      countryCode: "+44",
      phone: "7700900111",
      email: "zoya@beta.co.uk",
      company: "Beta",
      city: "London",
      country: "United Kingdom",
      tags: ["Trial"],
      groupIds: [],
      optInStatus: "pending" as const,
      optInSource: "Import",
      optInUpdatedAt: "2026-11-30",
      leadStatus: "new" as const,
      createdAt: "2026-11-30",
      lastInteractionAt: "2026-11-30",
      notes: [],
      activities: [],
    },
  ];

  const searched = filterAndSortContacts(
    sampleContacts,
    { search: "zoya@beta", optInFilter: "all", groupFilter: "all", tagFilter: "all" },
    "name",
    "asc"
  );
  assert.equal(searched.length, 1);
  assert.equal(searched[0]?.id, "c2");

  const filteredByGroup = filterAndSortContacts(
    sampleContacts,
    { search: "", optInFilter: "opted_in", groupFilter: "g1", tagFilter: "VIP" },
    "name",
    "asc"
  );
  assert.equal(filteredByGroup.length, 1);
  assert.equal(filteredByGroup[0]?.id, "c1");

  const csvRaw = `Full Name,Country Code,Phone,Email,Company,City,Country,Tags
New User,+1,4155550199,new@test.io,TestCo,SF,US,Lead
Dup Directory,+91,9820111222,dup@alpha.io,Alpha,Mumbai,India,VIP
Dup Batch,+1,4155550199,dup2@test.io,TestCo,SF,US,Lead
Bad Phone,+1,123,bad@test.io,TestCo,SF,US,Lead`;

  const parsedCsv = parseCsvText(csvRaw);
  assert.equal(parsedCsv.rows.length, 4);

  const validated = validateCsvImportRows(
    parsedCsv.rows,
    {
      name: "Full Name",
      countryCode: "Country Code",
      phone: "Phone",
      email: "Email",
      company: "Company",
      city: "City",
      country: "Country",
      tags: "Tags",
    },
    sampleContacts
  );
  assert.equal(validated[0]?.status, "valid");
  assert.equal(validated[1]?.status, "duplicate");
  assert.equal(validated[2]?.status, "duplicate");
  assert.equal(validated[3]?.status, "invalid");

  // File size and row count limits
  assert.equal(
    validateImportPayloadLimits({ fileSizeBytes: MAX_CSV_IMPORT_BYTES + 1, rowCount: 1 }).valid,
    false
  );
  assert.equal(
    validateImportPayloadLimits({ fileSizeBytes: 1024, rowCount: MAX_CSV_IMPORT_ROWS + 1 }).valid,
    false
  );
  assert.equal(
    validateImportPayloadLimits({ fileSizeBytes: 1024, rowCount: 0 }).valid,
    false
  );
  assert.equal(
    importContactsInputSchema.safeParse({
      fileName: "contacts.csv",
      rows: [
        { name: "New Lead", countryCode: "+1", phone: "4155550199", email: "new@lead.io" },
      ],
    }).success,
    true
  );

  const exportedCsv = buildContactsCsv(sampleContacts);
  assert.ok(exportedCsv.includes("Aarav Shah"));
  assert.ok(exportedCsv.includes("zoya@beta.co.uk"));
});

test("Contact Groups schemas, RBAC boundaries, static & dynamic membership, and CSV export", () => {
  const validGroup = createGroupInputSchema.safeParse({
    name: "VIP Buyers",
    description: "High-value WhatsApp opted-in accounts",
    type: "static",
    memberIds: ["550e8400-e29b-41d4-a716-446655440000"],
  });
  assert.equal(validGroup.success, true);

  assert.equal(
    updateGroupInputSchema.safeParse({
      id: "550e8400-e29b-41d4-a716-446655440000",
      name: "VIP Buyers Updated",
    }).success,
    true
  );
  assert.equal(
    addContactsToGroupSchema.safeParse({
      groupId: "550e8400-e29b-41d4-a716-446655440000",
      contactIds: ["660e8400-e29b-41d4-a716-446655440001"],
    }).success,
    true
  );
  assert.equal(
    removeContactsFromGroupSchema.safeParse({
      groupId: "550e8400-e29b-41d4-a716-446655440000",
      contactIds: [],
    }).success,
    false
  );

  // RBAC permissions across ADMIN, MANAGER, AGENT, ANALYST for Contacts & Groups
  const analyst = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ANALYST")!;
  const agent = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "AGENT")!;
  const manager = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "MANAGER")!;
  const admin = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ADMIN")!;

  assert.equal(hasPermission(analyst.permissions, "contacts.view"), true);
  assert.equal(hasPermission(analyst.permissions, "contacts.create"), false);
  assert.equal(hasPermission(analyst.permissions, "contacts.delete"), false);
  assert.equal(hasPermission(analyst.permissions, "groups.create"), false);

  assert.equal(hasPermission(agent.permissions, "contacts.create"), true);
  assert.equal(hasPermission(agent.permissions, "contacts.edit"), true);
  assert.equal(hasPermission(agent.permissions, "contacts.delete"), false);
  assert.equal(hasPermission(agent.permissions, "contacts.export"), false);
  assert.equal(hasPermission(agent.permissions, "groups.view"), true);
  assert.equal(hasPermission(agent.permissions, "groups.delete"), false);

  assert.equal(hasPermission(manager.permissions, "contacts.import"), true);
  assert.equal(hasPermission(manager.permissions, "contacts.delete"), true);
  assert.equal(hasPermission(manager.permissions, "groups.create"), true);
  assert.equal(hasPermission(admin.permissions, "groups.delete"), true);

  // Membership evaluation (static & dynamic)
  const contacts = [
    {
      id: "c1",
      name: "Meera",
      countryCode: "+91",
      phone: "9845012345",
      email: "meera@test.in",
      company: "Karma",
      city: "Chennai",
      country: "India",
      tags: ["VIP"],
      groupIds: ["g-static"],
      optInStatus: "opted_in" as const,
      optInSource: "Web",
      optInUpdatedAt: "2026-12-01",
      leadStatus: "customer" as const,
      createdAt: "2026-12-01",
      lastInteractionAt: "2026-12-01",
      notes: [],
      activities: [],
    },
    {
      id: "c2",
      name: "Lucas",
      countryCode: "+44",
      phone: "7700900881",
      email: "lucas@test.uk",
      company: "Nordic",
      city: "London",
      country: "United Kingdom",
      tags: ["Trial"],
      groupIds: [],
      optInStatus: "pending" as const,
      optInSource: "Import",
      optInUpdatedAt: "2026-12-01",
      leadStatus: "new" as const,
      createdAt: "2026-12-01",
      lastInteractionAt: "2026-12-01",
      notes: [],
      activities: [],
    },
  ];
  const staticGroup = {
    id: "g-static",
    name: "Manual VIPs",
    description: "Static group",
    color: "#16A36A",
    type: "static" as const,
    memberIds: ["c1"],
    tags: ["VIP"],
    createdBy: "Admin",
    createdAt: "2026-12-01",
    updatedAt: "2026-12-01",
    growthPercent: 0,
    activities: [],
  };
  const dynamicGroup = {
    id: "g-dynamic",
    name: "India Segment",
    description: "Dynamic segment",
    color: "#2563EB",
    type: "dynamic" as const,
    memberIds: [],
    segment: {
      combinator: "AND" as const,
      conditions: [
        {
          id: "cond-1",
          field: "country" as const,
          operator: "equals" as const,
          value: "India",
        },
      ],
    },
    tags: [],
    createdBy: "Admin",
    createdAt: "2026-12-01",
    updatedAt: "2026-12-01",
    growthPercent: 0,
    activities: [],
  };

  assert.deepEqual(
    resolveGroupMembers(staticGroup, contacts).map((m) => m.id),
    ["c1"]
  );
  assert.deepEqual(
    resolveGroupMembers(dynamicGroup, contacts).map((m) => m.id),
    ["c1"]
  );

  const groupCsv = buildGroupsCsv([staticGroup, dynamicGroup], contacts);
  assert.ok(groupCsv.includes("Manual VIPs"));
  assert.ok(groupCsv.includes("India Segment"));
});

test("WhatsApp Cloud API Config: detects missing env credentials gracefully without crashing", () => {
  const prevVersion = process.env.WHATSAPP_API_VERSION;
  const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const prevSecret = process.env.WHATSAPP_APP_SECRET;
  const prevVerify = process.env.WHATSAPP_VERIFY_TOKEN;
  const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  try {
    delete process.env.WHATSAPP_API_VERSION;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_APP_SECRET;
    delete process.env.WHATSAPP_VERIFY_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;

    const status = getWhatsAppEnvStatus();
    assert.equal(status.isConfigured, false);
    assert.ok(status.missingVariables.includes("WHATSAPP_API_VERSION"));
    assert.ok(status.missingVariables.includes("WHATSAPP_ACCESS_TOKEN"));
    assert.ok(status.missingVariables.includes("WHATSAPP_APP_SECRET"));

    assert.equal(isValidGraphApiVersion("v21.0"), true);
    assert.equal(isValidGraphApiVersion("21.0"), false);
    assert.equal(isValidGraphApiVersion(""), false);

    assert.throws(
      () => resolveGraphRuntimeConfig({}),
      (err: unknown) =>
        err instanceof MetaWhatsAppError &&
        err.category === "NOT_CONFIGURED" &&
        err.retryable === false
    );
  } finally {
    if (prevVersion !== undefined) process.env.WHATSAPP_API_VERSION = prevVersion;
    if (prevToken !== undefined) process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
    if (prevSecret !== undefined) process.env.WHATSAPP_APP_SECRET = prevSecret;
    if (prevVerify !== undefined) process.env.WHATSAPP_VERIFY_TOKEN = prevVerify;
    if (prevPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
  }
});

test("WhatsApp Cloud API Client: builds payloads, sends Bearer requests, retries transient 429, and stops on 400", async () => {
  assert.deepEqual(
    buildTextMessagePayload({
      toNormalizedPhone: "+919876543210",
      body: "Hello ConnectFlow",
      replyToMetaMessageId: "wamid.reply.1",
    }),
    {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "919876543210",
      type: "text",
      context: { message_id: "wamid.reply.1" },
      text: { body: "Hello ConnectFlow", preview_url: false },
    }
  );

  assert.deepEqual(
    buildTemplateMessagePayload({
      toNormalizedPhone: "+14155550199",
      templateName: "order_confirmation",
      languageCode: "en_US",
      bodyParameters: ["Aarav", "#1042"],
    }),
    {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "14155550199",
      type: "template",
      template: {
        name: "order_confirmation",
        language: { code: "en_US" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: "Aarav" },
              { type: "text", text: "#1042" },
            ],
          },
        ],
      },
    }
  );

  const mediaPayload = buildMediaMessagePayload({
    toNormalizedPhone: "+919876543210",
    mediaType: "document",
    mediaUrl: "https://cdn.example.com/invoice.pdf",
    filename: "invoice.pdf",
    caption: "Your invoice",
  });
  assert.equal(mediaPayload.type, "document");
  assert.equal(mediaPayload.to, "919876543210");

  const locPayload = buildLocationMessagePayload({
    toNormalizedPhone: "+919876543210",
    location: { latitude: 12.9716, longitude: 77.5946, name: "Bengaluru HQ" },
  });
  assert.equal(locPayload.type, "location");

  const originalFetch = globalThis.fetch;
  try {
    let attempts = 0;
    let capturedAuthHeader = "";
    let capturedUrl = "";

    globalThis.fetch = (async (input, init) => {
      attempts += 1;
      capturedUrl = String(input);
      const headers = new Headers(init?.headers);
      capturedAuthHeader = headers.get("Authorization") ?? "";

      if (attempts === 1) {
        return new Response(
          JSON.stringify({
            error: {
              message: "Rate limit hit",
              type: "OAuthException",
              code: 130429,
            },
          }),
          { status: 429, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          messaging_product: "whatsapp",
          contacts: [{ input: "919876543210", wa_id: "919876543210" }],
          messages: [{ id: "wamid.HBgMOTE5ODc2NTQzMjEwFQIAERgS" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const client = new MetaWhatsAppClient({
      baseUrl: "https://graph.facebook.com",
      apiVersion: "v21.0",
      accessToken: "EAA_test_token_123456789",
      maxTransientRetries: 1,
    });

    const sent = await client.sendTextMessage({
      phoneNumberId: "100200300400",
      toNormalizedPhone: "+919876543210",
      body: "Hi!",
    });

    assert.equal(attempts, 2, "Must retry transient 429 once before succeeding");
    assert.equal(
      capturedUrl,
      "https://graph.facebook.com/v21.0/100200300400/messages"
    );
    assert.equal(capturedAuthHeader, "Bearer EAA_test_token_123456789");
    assert.equal(sent.messages?.[0]?.id, "wamid.HBgMOTE5ODc2NTQzMjEwFQIAERgS");

    // Non-retryable 400 error (outside 24h window 131047) should NOT retry
    let permanentAttempts = 0;
    globalThis.fetch = (async () => {
      permanentAttempts += 1;
      return new Response(
        JSON.stringify({
          error: {
            message: "Re-engagement message",
            type: "OAuthException",
            code: 131047,
          },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    await assert.rejects(
      () =>
        client.sendTextMessage({
          phoneNumberId: "100200300400",
          toNormalizedPhone: "+919876543210",
          body: "Outside window",
        }),
      (err: unknown) =>
        err instanceof MetaWhatsAppError &&
        err.category === "VALIDATION" &&
        err.retryable === false &&
        err.metaCode === 131047
    );
    assert.equal(permanentAttempts, 1, "Permanent 400 must fail without retrying");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("WhatsApp Webhooks: verifies GET challenge, HMAC-SHA256 signatures, inbound mapping, and monotonic status", () => {
  const prevVerify = process.env.WHATSAPP_VERIFY_TOKEN;
  const prevSecret = process.env.WHATSAPP_APP_SECRET;

  try {
    process.env.WHATSAPP_VERIFY_TOKEN = "cf_verify_token_2026";
    process.env.WHATSAPP_APP_SECRET = "meta_app_secret_xyz";

    assert.equal(
      verifyMetaWebhookChallenge({
        mode: "subscribe",
        token: "cf_verify_token_2026",
        challenge: "99887766",
      }),
      "99887766"
    );
    assert.equal(
      verifyMetaWebhookChallenge({
        mode: "subscribe",
        token: "wrong_token",
        challenge: "99887766",
      }),
      null
    );

    const rawBody = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [{ id: "waba_123" }],
    });
    const goodSig = `sha256=${createHmac("sha256", "meta_app_secret_xyz")
      .update(rawBody)
      .digest("hex")}`;

    assert.equal(verifyMetaWebhookSignature(rawBody, goodSig), true);
    assert.equal(
      verifyMetaWebhookSignature(`${rawBody} `, goodSig),
      false,
      "Whitespace tampering must fail HMAC verification"
    );
    assert.equal(verifyMetaWebhookSignature(rawBody, null), false);

    // Inbound mapper
    const mappedText = mapInboundWebhookMessage({
      id: "wamid.in.1",
      from: "919876543210",
      timestamp: "1764672000",
      type: "text",
      text: { body: "Interested in enterprise pricing" },
    });
    assert.equal(mappedText.type, "TEXT");
    assert.equal(mappedText.content, "Interested in enterprise pricing");

    const mappedLocation = mapInboundWebhookMessage({
      id: "wamid.in.2",
      from: "919876543210",
      timestamp: "1764672005",
      type: "location",
      location: { latitude: 12.9716, longitude: 77.5946, name: "Office" },
    });
    assert.equal(mappedLocation.type, "LOCATION");
    assert.ok(mappedLocation.content.includes("Office"));

    // Status monotonic transitions
    assert.equal(isValidMessageStatusTransition("QUEUED", "SENT"), true);
    assert.equal(isValidMessageStatusTransition("SENT", "DELIVERED"), true);
    assert.equal(isValidMessageStatusTransition("DELIVERED", "READ"), true);
    assert.equal(isValidMessageStatusTransition("READ", "DELIVERED"), false);
    assert.equal(isValidMessageStatusTransition("DELIVERED", "SENT"), false);
    assert.equal(isValidMessageStatusTransition("READ", "FAILED"), false);

    assert.equal(
      parseProviderUnixTimestamp("1764672000")?.toISOString(),
      "2025-12-02T10:40:00.000Z"
    );
    assert.deepEqual(splitCountryAndPhone("919876543210"), {
      countryCode: "+91",
      phone: "9876543210",
      normalized: "+919876543210",
    });
  } finally {
    if (prevVerify !== undefined) process.env.WHATSAPP_VERIFY_TOKEN = prevVerify;
    else delete process.env.WHATSAPP_VERIFY_TOKEN;
    if (prevSecret !== undefined) process.env.WHATSAPP_APP_SECRET = prevSecret;
    else delete process.env.WHATSAPP_APP_SECRET;
  }
});

test("WhatsApp Accounts, Messaging & Conversations: validates Zod inputs and RBAC boundaries", () => {
  assert.equal(
    createWhatsAppAccountSchema.safeParse({
      portfolioId: "99887766",
      wabaId: "1122334455",
      businessName: "Acme Corp",
      countryCode: "+91",
      phoneNumber: "9876543210",
      displayName: "Acme Support",
      phoneNumberId: "5544332211",
    }).success,
    true
  );

  assert.equal(
    sendTextMessageSchema.safeParse({
      conversationId: "00000000-0000-4000-8000-000000000001",
      text: "   ",
    }).success,
    false
  );

  assert.equal(
    sendTemplateMessageSchema.safeParse({
      conversationId: "00000000-0000-4000-8000-000000000001",
      templateId: "not-a-uuid",
    }).success,
    false
  );

  assert.equal(
    sendMediaMessageSchema.safeParse({
      conversationId: "00000000-0000-4000-8000-000000000001",
      mediaType: "IMAGE",
      fileName: "banner.png",
      mimeType: "image/png",
      fileSize: 2048,
      mediaUrl: "https://cdn.example.com/banner.png",
    }).success,
    true
  );

  assert.equal(
    assignConversationSchema.safeParse({
      conversationId: "00000000-0000-4000-8000-000000000001",
      assignedToUserId: null,
    }).success,
    true
  );

  const analystRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ANALYST")!;
  const agentRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "AGENT")!;
  assert.equal(hasPermission(analystRole.permissions, "whatsapp.manage"), false);
  assert.equal(hasPermission(agentRole.permissions, "inbox.messages.send"), true);
  assert.equal(hasPermission(agentRole.permissions, "inbox.conversations.assign"), true);
});

test("Message Templates: validates categories, naming rules, sequential variables, limits, and buttons", () => {
  // Valid UTILITY template with sequential variables & mixed buttons
  const validResult = createTemplateSchema.safeParse({
    name: "order_dispatch_v2",
    category: "UTILITY",
    language: "en_US",
    headerType: "TEXT",
    headerText: "Order Dispatched",
    body: "Hi {{1}}, your order {{2}} has shipped cleanly.",
    footer: "ConnectFlow Alerts",
    buttons: [
      { type: "QUICK_REPLY", label: "Track Order" },
      { type: "URL", label: "Open Link", value: "https://example.com/track" },
      { type: "PHONE_NUMBER", label: "Call Support", value: "+14155550199" },
    ],
    sampleValues: { "1": "Aarav", "2": "#CF-109" },
  });
  assert.equal(validResult.success, true);

  // Invalid name characters
  assert.equal(
    createTemplateSchema.safeParse({
      name: "Order Dispatch V2!",
      category: "MARKETING",
      language: "en_US",
      body: "Hello {{1}}, check our seasonal offer today.",
    }).success,
    false
  );

  // Unsupported category
  assert.equal(
    createTemplateSchema.safeParse({
      name: "valid_name_here",
      category: "PROMOTIONAL",
      language: "en_US",
      body: "Hello there, valid length message text.",
    }).success,
    false
  );

  // Sequential variables: {{0}} disallowed, gap {{1}} + {{3}} disallowed
  assert.notEqual(validateSequentialVariables("Code {{0}} is invalid"), null);
  assert.notEqual(
    validateSequentialVariables("Hi {{1}}, order {{3}} missing two"),
    null
  );
  assert.equal(
    validateSequentialVariables("Hi {{1}}, order {{2}} ready!"),
    null
  );
  assert.deepEqual(extractTemplateVariables("Hi {{2}}, {{1}} and {{2}}"), [
    "1",
    "2",
  ]);

  assert.equal(
    createTemplateSchema.safeParse({
      name: "gap_var_test",
      category: "AUTHENTICATION",
      language: "en_US",
      body: "Hello {{1}}, your OTP code is {{3}}.",
    }).success,
    false
  );

  // Character limits exceeded
  assert.equal(
    createTemplateSchema.safeParse({
      name: "too_long_header",
      category: "UTILITY",
      language: "en_US",
      headerType: "TEXT",
      headerText: "x".repeat(61),
      body: "Valid message body text here.",
    }).success,
    false
  );

  // Button constraints (max 3, URL validation, phone digits)
  assert.notEqual(
    validateTemplateButtons([
      { id: "1", type: "url", label: "Bad URL", value: "ftp://invalid" },
    ]),
    null
  );
  assert.notEqual(
    validateTemplateButtons([
      { id: "1", type: "phone", label: "Short", value: "123" },
    ]),
    null
  );

  // Update schema rejects invalid UUID
  assert.equal(
    updateTemplateSchema.safeParse({ id: "not-a-uuid", body: "Updated valid body text" }).success,
    false
  );

  // Pagination & filter query defaults
  const query = getTemplatesQuerySchema.parse({});
  assert.equal(query.page, 1);
  assert.equal(query.pageSize, 10);
  assert.equal(query.category, "ALL");
  assert.equal(query.status, "ALL");
});

test("Message Templates: renders preview variables, maps Meta payloads, lifecycle statuses, and handles provider API & errors", async () => {
  // Real-time preview substitution
  const preview = renderManagedTemplateBody(
    "Hi {{1}}, your package {{2}} arrives {{3}}.",
    { "1": "Priya", "2": "#904" }
  );
  assert.equal(preview, "Hi Priya, your package #904 arrives {{3}}.");

  // Meta payload builder + language & status mapping
  assert.equal(mapMetaLanguageCode("English (US)"), "en_US");
  assert.equal(mapMetaLanguageCode("en_IN"), "en_IN");

  assert.equal(mapMetaTemplateStatusToPrisma("APPROVED"), "APPROVED");
  assert.equal(mapMetaTemplateStatusToPrisma("REJECTED"), "REJECTED");
  assert.equal(mapMetaTemplateStatusToPrisma("IN_APPEAL"), "PENDING");
  assert.equal(mapMetaTemplateStatusToPrisma("PAUSED"), "PAUSED");
  assert.equal(mapMetaTemplateStatusToPrisma("DISABLED"), "DISABLED");

  const metaPayload = buildMetaTemplatePayload({
    name: "payment_receipt_v1",
    category: "UTILITY",
    language: "English (US)",
    headerType: "TEXT",
    headerContent: "Payment Received",
    body: "Thanks {{1}}, we received {{2}}.",
    footer: "ConnectFlow Billing",
    sampleValues: { "1": "Rohan", "2": "$49.00" },
    buttons: [
      { type: "URL", label: "View Invoice", value: "https://app.example.com/inv" },
    ],
  });

  assert.equal(metaPayload.language, "en_US");
  assert.equal(metaPayload.category, "UTILITY");
  assert.equal(metaPayload.components.length, 4);
  const bodyComp = metaPayload.components.find((c) => c.type === "BODY");
  assert.deepEqual(bodyComp?.example?.body_text, [["Rohan", "$49.00"]]);

  // Provider create / list / delete via mocked fetch
  const calls: Array<{ url: string; method: string }> = [];
  const originalFetch = globalThis.fetch;

  try {
    globalThis.fetch = (async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method });

      if (method === "POST") {
        return new Response(
          JSON.stringify({ id: "meta_tpl_9001", status: "PENDING" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (method === "GET") {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "meta_tpl_9001",
                name: "payment_receipt_v1",
                category: "UTILITY",
                language: "en_US",
                status: "REJECTED",
                rejected_reason: "VARIABLE_MISSING_SAMPLE",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (method === "DELETE") {
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;

    const client = new MetaWhatsAppClient({
      baseUrl: "https://graph.facebook.com",
      apiVersion: "v21.0",
      accessToken: "EAA_test_token_templates",
      maxTransientRetries: 0,
    });

    const created = await client.createMessageTemplate("1234567890", metaPayload);
    assert.equal(created.id, "meta_tpl_9001");
    assert.equal(created.status, "PENDING");

    const listed = await client.listMessageTemplates("1234567890", "payment_receipt_v1");
    assert.equal(listed.data?.[0]?.status, "REJECTED");
    assert.equal(listed.data?.[0]?.rejected_reason, "VARIABLE_MISSING_SAMPLE");

    const deleted = await client.deleteMessageTemplate("1234567890", {
      name: "payment_receipt_v1",
      hsmId: "meta_tpl_9001",
    });
    assert.equal(deleted.success, true);

    assert.equal(calls[0].method, "POST");
    assert.ok(calls[0].url.endsWith("/v21.0/1234567890/message_templates"));
    assert.equal(calls[1].method, "GET");
    assert.ok(calls[1].url.includes("name=payment_receipt_v1"));
    assert.equal(calls[2].method, "DELETE");
    assert.ok(calls[2].url.includes("hsm_id=meta_tpl_9001"));

    // Provider validation error (HTTP 400 duplicate/invalid template) surfaces MetaWhatsAppError
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: {
            message: "Invalid template parameter name",
            type: "OAuthException",
            code: 100,
            error_subcode: 2388023,
          },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    await assert.rejects(
      () => client.createMessageTemplate("1234567890", metaPayload),
      (err: unknown) =>
        err instanceof MetaWhatsAppError &&
        err.category === "VALIDATION" &&
        err.metaCode === 100 &&
        err.retryable === false
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  // RBAC permissions enforcement for templates
  const analystRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ANALYST")!;
  const agentRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "AGENT")!;
  const managerRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "MANAGER")!;
  const adminRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ADMIN")!;

  assert.equal(hasPermission(analystRole.permissions, "templates.view"), true);
  assert.equal(hasPermission(analystRole.permissions, "templates.create"), false);
  assert.equal(hasPermission(agentRole.permissions, "templates.view"), true);
  assert.equal(hasPermission(agentRole.permissions, "templates.edit"), false);
  assert.equal(hasPermission(agentRole.permissions, "templates.approval.manage"), false);
  assert.equal(hasPermission(managerRole.permissions, "templates.create"), true);
  assert.equal(hasPermission(managerRole.permissions, "templates.approval.manage"), true);
  assert.equal(hasPermission(adminRole.permissions, "templates.delete"), true);
});

test("Campaigns: validates inputs, audience consent/opt-out/dedup filtering, template compatibility, and variable mapping", () => {
  // Valid draft creation schema
  assert.equal(
    createCampaignInputSchema.safeParse({
      name: "Winter VIP Broadcast",
      description: "Early access launch alerts for opted-in VIP members.",
      category: "PROMOTIONAL",
      templateId: "00000000-0000-4000-8000-000000000010",
      selectedGroupIds: ["00000000-0000-4000-8000-000000000020"],
      variableMappings: { "1": "{{contact.name}}" },
      variableFallbacks: { "1": "Valued Customer" },
      mode: "draft",
      timezone: "Asia/Kolkata",
    }).success,
    true
  );

  // Past schedule rejected
  const now = Date.parse("2026-12-02T12:00:00Z");
  assert.equal(
    validateScheduleDateTime("2026-12-02T10:00:00Z", now).valid,
    false
  );
  assert.equal(
    validateScheduleDateTime("2026-12-03T10:00:00Z", now).valid,
    true
  );
  assert.equal(validateScheduleDateTime("not-a-date", now).valid, false);

  assert.equal(
    scheduleCampaignInputSchema.safeParse({
      campaignId: "bad-id",
      scheduledAt: "2026-12-03T10:00:00Z",
      timezone: "UTC",
    }).success,
    false
  );

  const listDefaults = getCampaignsQuerySchema.parse({});
  assert.equal(listDefaults.page, 1);
  assert.equal(listDefaults.status, "ALL");

  const rcpDefaults = getCampaignRecipientsQuerySchema.parse({
    campaignId: "00000000-0000-4000-8000-000000000010",
  });
  assert.equal(rcpDefaults.status, "ALL");

  // Audience consent, opt-out, invalid phone, and phone deduplication
  const candidates = [
    {
      id: "c1",
      fullName: "Aarav Mehta",
      countryCode: "+91",
      phoneNumber: "9876543210",
      normalizedPhoneNumber: "+919876543210",
      leadStatus: "QUALIFIED",
      tags: ["VIP"],
      optInStatus: "opted_in" as const,
    },
    {
      id: "c2",
      fullName: "Duplicate Phone",
      countryCode: "+91",
      phoneNumber: "9876543210",
      normalizedPhoneNumber: "+919876543210",
      leadStatus: "NEW",
      tags: [],
      optInStatus: "opted_in" as const,
    },
    {
      id: "c3",
      fullName: "Opted Out User",
      countryCode: "+91",
      phoneNumber: "9876543211",
      normalizedPhoneNumber: "+919876543211",
      leadStatus: "NEW",
      tags: [],
      optInStatus: "opted_out" as const,
    },
    {
      id: "c4",
      fullName: "Pending Consent",
      countryCode: "+91",
      phoneNumber: "9876543212",
      normalizedPhoneNumber: "+919876543212",
      leadStatus: "NEW",
      tags: [],
      optInStatus: "pending" as const,
    },
    {
      id: "c5",
      fullName: "Invalid Phone",
      countryCode: "+91",
      phoneNumber: "12",
      normalizedPhoneNumber: "invalid",
      leadStatus: "NEW",
      tags: [],
      optInStatus: "opted_in" as const,
    },
  ];

  // PROMOTIONAL requires opted_in & excludes pending, opted_out, invalid, duplicate
  const promoEval = evaluateCampaignAudience(candidates, "PROMOTIONAL");
  assert.deepEqual(
    promoEval.eligible.map((c) => c.id),
    ["c1"]
  );
  assert.equal(promoEval.deduplicatedCount, 1);
  assert.equal(promoEval.optedOut.length, 1);
  assert.equal(promoEval.missingConsent.length, 1);
  assert.equal(promoEval.invalidPhone.length, 1);

  // UTILITY still strictly excludes OPTED_OUT and invalid phones
  const utilEval = evaluateCampaignAudience(candidates, "UTILITY");
  assert.deepEqual(
    utilEval.eligible.map((c) => c.id),
    ["c1", "c4"]
  );
  assert.equal(utilEval.optedOut.length, 1);

  // Account-template compatibility check
  assert.equal(isTemplateCompatibleWithAccount(null, "acc-1"), true);
  assert.equal(isTemplateCompatibleWithAccount("acc-1", "acc-1"), true);
  assert.equal(isTemplateCompatibleWithAccount("acc-2", "acc-1"), false);

  // Variable mapping + fallback resolution
  const resolvedParams = resolveRecipientTemplateParameters(
    ["2", "1", "3"],
    [
      { variableKey: "1", sourceField: "{{contact.name}}", defaultValue: "Guest" },
      { variableKey: "2", sourceField: "{{contact.company}}", defaultValue: "Your Team" },
      { variableKey: "3", sourceField: "", defaultValue: "WINTER20" },
    ],
    {
      fullName: "Ananya Verma",
      company: "",
      normalizedPhoneNumber: "+919876543210",
    }
  );
  assert.deepEqual(resolvedParams, ["Ananya Verma", "Your Team", "WINTER20"]);
});

test("Campaigns: enforces monotonic recipient lifecycle, analytics distinction, and RBAC permissions", () => {
  // Valid progression: PENDING -> QUEUED -> PROCESSING -> SENT -> DELIVERED -> READ
  assert.equal(isValidCampaignRecipientTransition("PENDING", "QUEUED"), true);
  assert.equal(isValidCampaignRecipientTransition("QUEUED", "PROCESSING"), true);
  assert.equal(isValidCampaignRecipientTransition("PROCESSING", "SENT"), true);
  assert.equal(isValidCampaignRecipientTransition("SENT", "DELIVERED"), true);
  assert.equal(isValidCampaignRecipientTransition("DELIVERED", "READ"), true);

  // Idempotent & terminal guards
  assert.equal(isValidCampaignRecipientTransition("SENT", "SENT"), false);
  assert.equal(isValidCampaignRecipientTransition("DELIVERED", "SENT"), false);
  assert.equal(isValidCampaignRecipientTransition("READ", "DELIVERED"), false);
  assert.equal(isValidCampaignRecipientTransition("READ", "FAILED"), false);
  assert.equal(isValidCampaignRecipientTransition("DELIVERED", "FAILED"), false);
  assert.equal(isValidCampaignRecipientTransition("FAILED", "SENT"), false);
  assert.equal(isValidCampaignRecipientTransition("SKIPPED", "QUEUED"), false);

  // Pre-send cancellation & error handling
  assert.equal(isValidCampaignRecipientTransition("QUEUED", "SKIPPED"), true);
  assert.equal(isValidCampaignRecipientTransition("SENT", "SKIPPED"), false);
  assert.equal(isValidCampaignRecipientTransition("PROCESSING", "FAILED"), true);

  // Distinct analytics never conflate SENT with DELIVERED
  const metrics = calculateCampaignAnalyticsMetrics({
    totalTargeted: 100,
    pendingCount: 0,
    queuedCount: 10,
    processingCount: 0,
    sentCount: 80,
    deliveredCount: 60,
    readCount: 30,
    failedCount: 5,
    skippedCount: 5,
  });
  assert.equal(metrics.sentCount, 80);
  assert.equal(metrics.deliveredCount, 60);
  assert.equal(metrics.deliveryRate, 75);
  assert.equal(metrics.readRate, 50);

  // RBAC permissions check across roles
  const analystRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ANALYST")!;
  const agentRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "AGENT")!;
  const managerRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "MANAGER")!;
  const adminRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ADMIN")!;

  assert.equal(hasPermission(analystRole.permissions, "campaigns.view"), true);
  assert.equal(hasPermission(analystRole.permissions, "campaigns.create"), false);
  assert.equal(hasPermission(analystRole.permissions, "campaigns.send"), false);
  assert.equal(hasPermission(agentRole.permissions, "campaigns.send"), false);
  assert.equal(hasPermission(managerRole.permissions, "campaigns.send"), true);
  assert.equal(hasPermission(managerRole.permissions, "campaigns.pause"), true);
  assert.equal(hasPermission(adminRole.permissions, "campaigns.delete"), true);
});

test("Scheduled Messages: Zod validation, DST-safe IANA timezone conversion, and monotonic status transitions", () => {
  // Zod validation: TEMPLATE requires templateId, SESSION_REPLY requires content, IANA timezone validated
  const validTemplateSchedule = createScheduledMessageInputSchema.safeParse({
    contactId: "11111111-1111-4111-8111-111111111111",
    messageType: "TEMPLATE",
    templateId: "22222222-2222-4222-8222-222222222222",
    scheduledDate: "2026-12-10",
    scheduledTime: "10:30",
    timezone: "Asia/Kolkata",
  });
  assert.equal(validTemplateSchedule.success, true);

  const missingTemplate = createScheduledMessageInputSchema.safeParse({
    contactId: "11111111-1111-4111-8111-111111111111",
    messageType: "TEMPLATE",
    scheduledDate: "2026-12-10",
    scheduledTime: "10:30",
    timezone: "Asia/Kolkata",
  });
  assert.equal(missingTemplate.success, false);

  const invalidTimezone = createScheduledMessageInputSchema.safeParse({
    contactId: "11111111-1111-4111-8111-111111111111",
    messageType: "SESSION_REPLY",
    content: "Hello",
    scheduledDate: "2026-12-10",
    scheduledTime: "10:30",
    timezone: "Mars/Olympus",
  });
  assert.equal(invalidTimezone.success, false);

  const validPartialUpdate = updateScheduledMessageInputSchema.safeParse({
    id: "33333333-3333-4333-8333-333333333333",
    scheduledDate: "2026-12-15",
    scheduledTime: "14:00",
    timezone: "America/New_York",
  });
  assert.equal(validPartialUpdate.success, true);

  // Timezone validation & DST conversion
  assert.equal(isValidIanaTimezone("Asia/Kolkata"), true);
  assert.equal(isValidIanaTimezone("Not/A_Zone"), false);

  // Asia/Kolkata is fixed UTC+05:30 -> 2026-12-10 10:30 IST = 05:00 UTC
  const kolkataUtc = localDateTimeInTimezoneToUtc(
    "2026-12-10",
    "10:30",
    "Asia/Kolkata"
  );
  assert.equal(kolkataUtc.toISOString(), "2026-12-10T05:00:00.000Z");
  const formattedKolkata = formatUtcInTimezone(kolkataUtc, "Asia/Kolkata");
  assert.equal(formattedKolkata.date, "2026-12-10");
  assert.equal(formattedKolkata.time, "10:30");

  // DST test: America/New_York summer (EDT, UTC-4) vs winter (EST, UTC-5)
  const summerNy = localDateTimeInTimezoneToUtc(
    "2026-07-15",
    "09:00",
    "America/New_York"
  );
  assert.equal(summerNy.toISOString(), "2026-07-15T13:00:00.000Z");
  const winterNy = localDateTimeInTimezoneToUtc(
    "2026-12-15",
    "09:00",
    "America/New_York"
  );
  assert.equal(winterNy.toISOString(), "2026-12-15T14:00:00.000Z");

  // Status transition monotonicity
  assert.equal(isValidScheduledStatusTransition("DRAFT", "SCHEDULED"), true);
  assert.equal(isValidScheduledStatusTransition("SCHEDULED", "PROCESSING"), true);
  assert.equal(isValidScheduledStatusTransition("PROCESSING", "SENT"), true);
  assert.equal(isValidScheduledStatusTransition("SENT", "DELIVERED"), true);
  assert.equal(isValidScheduledStatusTransition("DELIVERED", "READ"), true);
  assert.equal(isValidScheduledStatusTransition("READ", "DELIVERED"), false);
  assert.equal(isValidScheduledStatusTransition("SCHEDULED", "CANCELLED"), true);
  assert.equal(isValidScheduledStatusTransition("SENT", "CANCELLED"), false);
  assert.equal(isValidScheduledStatusTransition("CANCELLED", "SCHEDULED"), false);
});

test("Automation Engine: triggers, loop/quota guards, conditions, WAIT delays, dry-run & RBAC", () => {
  // Zod validation & graph activation validation
  const createValid = createWorkflowInputSchema.safeParse({
    name: "VIP Inbound Reply",
    description: "Send greeting template for VIP inquiries.",
    triggerType: "INBOUND_MESSAGE_RECEIVED",
    nodes: [
      {
        id: "t1",
        kind: "trigger",
        title: "Inbound Message",
        subtype: "INBOUND_MESSAGE_RECEIVED",
        configSummary: "Inbound",
        params: {},
      },
      {
        id: "a1",
        kind: "action",
        title: "Tag VIP",
        subtype: "ADD_CONTACT_TAG",
        configSummary: "Add VIP",
        params: { tag: "VIP" },
      },
    ],
  });
  assert.equal(createValid.success, true);

  const testValid = testWorkflowInputSchema.safeParse({
    workflowId: "44444444-4444-4444-8444-444444444444",
    messageContent: "Need pricing",
    persistDryRunLog: false,
  });
  assert.equal(testValid.success, true);

  assert.equal(
    validateWorkflowNodesForActivation([
      {
        id: "t1",
        kind: "trigger",
        title: "Trigger",
        subtype: "CONTACT_CREATED",
        configSummary: "",
        params: {},
      },
    ]).valid,
    false
  );
  assert.equal(
    validateWorkflowNodesForActivation([
      {
        id: "t1",
        kind: "trigger",
        title: "Trigger",
        subtype: "CONTACT_CREATED",
        configSummary: "",
        params: {},
      },
      {
        id: "a1",
        kind: "action",
        title: "Notify",
        subtype: "INTERNAL_NOTIFICATION",
        configSummary: "Ping",
        params: {},
      },
    ]).valid,
    true
  );

  // Trigger normalization (canonical & UI alias names)
  assert.equal(normalizeTriggerType("Incoming WhatsApp Message"), "INBOUND_MESSAGE_RECEIVED");
  assert.equal(normalizeTriggerType("CONTACT_TAG_ADDED"), "CONTACT_TAG_ADDED");
  assert.equal(normalizeTriggerType("UNKNOWN_EVENT"), null);

  // Recursion, cycle, and rate quota guards
  assert.equal(
    canDispatchWorkflowEvent({
      workflowId: "wf-1",
      depth: 0,
      visitedWorkflowIds: [],
      recentOrgExecutionsCount: 10,
    }).allowed,
    true
  );
  assert.equal(
    canDispatchWorkflowEvent({
      workflowId: "wf-1",
      depth: MAX_WORKFLOW_DEPTH,
      visitedWorkflowIds: [],
      recentOrgExecutionsCount: 0,
    }).allowed,
    false
  );
  assert.equal(
    canDispatchWorkflowEvent({
      workflowId: "wf-1",
      depth: 1,
      visitedWorkflowIds: ["wf-1"],
      recentOrgExecutionsCount: 0,
    }).allowed,
    false
  );
  assert.equal(
    canDispatchWorkflowEvent({
      workflowId: "wf-2",
      depth: 1,
      visitedWorkflowIds: ["wf-1"],
      recentOrgExecutionsCount: MAX_EXECUTIONS_PER_ORG_PER_HOUR,
    }).allowed,
    false
  );

  // Condition evaluation suite
  const snapshot = {
    contactTags: ["VIP", "Enterprise"],
    contactGroupIds: ["grp-1"],
    leadStatus: "QUALIFIED",
    optInStatus: "OPTED_IN",
    customFields: { plan: "pro" },
    conversationStatus: "OPEN",
    messageContent: "Looking for enterprise pricing tier",
    now: new Date("2026-12-10T10:00:00.000Z"),
  };

  assert.equal(
    evaluateWorkflowConditionNode(
      { subtype: "CONTACT_TAG", params: { tag: "vip", operator: "has" } },
      snapshot
    ).matched,
    true
  );
  assert.equal(
    evaluateWorkflowConditionNode(
      { subtype: "CONTACT_TAG", params: { tag: "vip", operator: "not_has" } },
      snapshot
    ).matched,
    false
  );
  assert.equal(
    evaluateWorkflowConditionNode(
      { subtype: "CONTACT_GROUP", params: { groupId: "grp-1" } },
      snapshot
    ).matched,
    true
  );
  assert.equal(
    evaluateWorkflowConditionNode(
      { subtype: "LEAD_STATUS", params: { leadStatus: "QUALIFIED" } },
      snapshot
    ).matched,
    true
  );
  assert.equal(
    evaluateWorkflowConditionNode(
      { subtype: "CUSTOM_FIELD", params: { fieldKey: "plan", value: "pro" } },
      snapshot
    ).matched,
    true
  );
  assert.equal(
    evaluateWorkflowConditionNode(
      { subtype: "CONVERSATION_STATUS", params: { status: "OPEN" } },
      snapshot
    ).matched,
    true
  );
  assert.equal(
    evaluateWorkflowConditionNode(
      { subtype: "MESSAGE_CONTENT", params: { keywords: "discount, pricing" } },
      snapshot
    ).matched,
    true
  );
  assert.equal(
    evaluateWorkflowConditionNode(
      {
        subtype: "TIME_WINDOW",
        params: { timezone: "UTC", startHour: "9", endHour: "18" },
      },
      snapshot
    ).matched,
    true
  );
  assert.equal(
    evaluateWorkflowConditionNode(
      { subtype: "OPT_IN_STATUS", params: { value: "OPTED_IN" } },
      snapshot
    ).matched,
    true
  );

  // WAIT delay duration parsing
  assert.equal(parseWaitDurationMs({ duration: "2 hours" }), 2 * 60 * 60 * 1000);
  assert.equal(parseWaitDurationMs({ duration: "15 minutes" }), 15 * 60 * 1000);

  // Non-mutating Dry-Run simulation
  const dryPass = simulateWorkflowDryRun({
    nodes: [
      {
        id: "n1",
        kind: "trigger",
        title: "Inbound",
        subtype: "INBOUND_MESSAGE_RECEIVED",
        configSummary: "",
        params: {},
      },
      {
        id: "n2",
        kind: "condition",
        title: "Tag VIP",
        subtype: "CONTACT_TAG",
        configSummary: "Has VIP",
        params: { tag: "VIP" },
      },
      {
        id: "n3",
        kind: "delay",
        title: "Wait 15m",
        subtype: "WAIT",
        configSummary: "15 minutes",
        params: { duration: "15 minutes" },
      },
      {
        id: "n4",
        kind: "action",
        title: "Send Reply",
        subtype: "SEND_TEXT_MESSAGE",
        configSummary: "Welcome",
        params: { message: "Welcome!" },
      },
    ],
    snapshot,
  });
  assert.equal(dryPass.outcome, "SUCCESS");
  assert.equal(dryPass.steps.length, 4);

  const drySkip = simulateWorkflowDryRun({
    nodes: [
      {
        id: "n1",
        kind: "trigger",
        title: "Inbound",
        subtype: "INBOUND_MESSAGE_RECEIVED",
        configSummary: "",
        params: {},
      },
      {
        id: "n2",
        kind: "condition",
        title: "Missing Tag",
        subtype: "CONTACT_TAG",
        configSummary: "Has CHURN",
        params: { tag: "CHURN" },
      },
      {
        id: "n3",
        kind: "action",
        title: "Never Reached",
        subtype: "INTERNAL_NOTIFICATION",
        configSummary: "",
        params: {},
      },
    ],
    snapshot,
  });
  assert.equal(drySkip.outcome, "SKIPPED");
  assert.equal(drySkip.steps.length, 2);

  // RBAC enforcement for Scheduled Messages & Automation across workspace roles
  const analystRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ANALYST")!;
  const agentRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "AGENT")!;
  const managerRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "MANAGER")!;
  const adminRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ADMIN")!;

  assert.equal(hasPermission(analystRole.permissions, "scheduled.manage"), false);
  assert.equal(hasPermission(analystRole.permissions, "automation.manage"), false);
  assert.equal(hasPermission(agentRole.permissions, "scheduled.view"), true);
  assert.equal(hasPermission(agentRole.permissions, "scheduled.manage"), false);
  assert.equal(hasPermission(agentRole.permissions, "automation.manage"), false);
  assert.equal(hasPermission(managerRole.permissions, "scheduled.manage"), true);
  assert.equal(hasPermission(managerRole.permissions, "automation.manage"), true);
  assert.equal(hasPermission(adminRole.permissions, "scheduled.manage"), true);
  assert.equal(hasPermission(adminRole.permissions, "automation.manage"), true);
});

test("Analytics: timezone-aware date boundaries, status distinction, latencies, exports & RBAC", () => {
  // 1. Message status distinction: SENT is never counted as DELIVERED
  const msgMetrics = computeMessageMetrics({
    queuedCount: 5,
    sentOnlyCount: 40,
    deliveredOnlyCount: 30,
    readCount: 30,
    failedCount: 10,
    inboundCount: 25,
    outboundCount: 115,
  });
  assert.equal(msgMetrics.pendingCount, 5);
  assert.equal(msgMetrics.sentOnlyCount, 40);
  assert.equal(msgMetrics.totalSent, 100); // 40 + 30 + 30
  assert.equal(msgMetrics.deliveredTotal, 60); // 30 + 30 (SENT=40 excluded)
  assert.equal(msgMetrics.readTotal, 30);
  assert.equal(msgMetrics.failedTotal, 10);
  assert.equal(msgMetrics.deliveryRate, 60); // 60 / 100
  assert.equal(msgMetrics.readRate, 50); // 30 / 60
  assert.equal(msgMetrics.failureRate, 9.1); // 10 / 110

  // 2. Date boundaries respect organization timezone with non-overlapping prev range
  const fixedNow = new Date("2026-12-03T10:15:00.000Z"); // 15:45 IST in Asia/Kolkata
  const todayIst = resolveDateRangeBounds({
    preset: "today",
    timezone: "Asia/Kolkata",
    now: fixedNow,
  });
  assert.equal(todayIst.fromDateKey, "2026-12-03");
  assert.equal(todayIst.toDateKey, "2026-12-03");
  assert.equal(todayIst.fromUtc.toISOString(), "2026-12-02T18:30:00.000Z");
  assert.equal(todayIst.toUtc.toISOString(), "2026-12-03T18:29:59.999Z");
  assert.equal(todayIst.prevFromUtc.toISOString(), "2026-12-01T18:30:00.000Z");
  assert.equal(todayIst.prevToUtc.toISOString(), "2026-12-02T18:29:59.999Z");

  const yesterdayBounds = resolveDateRangeBounds({
    preset: "yesterday",
    timezone: "Asia/Kolkata",
    now: fixedNow,
  });
  assert.equal(yesterdayBounds.fromDateKey, "2026-12-02");
  assert.equal(yesterdayBounds.toDateKey, "2026-12-02");

  const thisMonth = resolveDateRangeBounds({
    preset: "this_month",
    timezone: "UTC",
    now: fixedNow,
  });
  assert.equal(thisMonth.fromDateKey, "2026-12-01");
  assert.equal(thisMonth.toDateKey, "2026-12-03");
  assert.deepEqual(
    enumerateDateKeys(thisMonth.fromDateKey, thisMonth.toDateKey),
    ["2026-12-01", "2026-12-02", "2026-12-03"]
  );

  const lastMonth = resolveDateRangeBounds({
    preset: "last_month",
    timezone: "UTC",
    now: fixedNow,
  });
  assert.equal(lastMonth.fromDateKey, "2026-11-01");
  assert.equal(lastMonth.toDateKey, "2026-11-30");

  assert.throws(() =>
    resolveDateRangeBounds({
      preset: "custom",
      custom: { from: "2025-01-01", to: "2026-12-01" },
      timezone: "UTC",
    })
  );

  // 3. Campaign metrics consistency
  const campRates = computeCampaignMetricRates({
    totalTargeted: 200,
    queuedCount: 20,
    pendingCount: 10,
    sentCount: 120,
    deliveredCount: 90,
    readCount: 45,
    failedCount: 30,
    skippedCount: 20,
  });
  assert.equal(campRates.deliveryRate, 75);
  assert.equal(campRates.readRate, 50);
  assert.equal(campRates.failureRate, 20);

  // 4. Conversation response & resolution latency (null when unavailable)
  const emptyLatency = computeConversationLatencies([
    {
      conversationId: "c-no-reply",
      status: "OPEN",
      createdAt: new Date("2026-12-03T10:00:00Z"),
      updatedAt: new Date("2026-12-03T10:05:00Z"),
      messages: [
        { direction: "INBOUND", createdAt: new Date("2026-12-03T10:00:00Z") },
      ],
    },
  ]);
  assert.equal(emptyLatency.avgResponseMinutes, null);
  assert.equal(emptyLatency.avgResolutionMinutes, null);

  const realLatency = computeConversationLatencies([
    {
      conversationId: "c-1",
      status: "CLOSED",
      createdAt: new Date("2026-12-03T10:00:00Z"),
      updatedAt: new Date("2026-12-03T10:30:00Z"),
      messages: [
        { direction: "INBOUND", createdAt: new Date("2026-12-03T10:02:00Z") },
        { direction: "OUTBOUND", createdAt: new Date("2026-12-03T10:07:00Z") },
        { direction: "OUTBOUND", createdAt: new Date("2026-12-03T10:15:00Z") },
      ],
    },
  ]);
  assert.equal(realLatency.avgResponseMinutes, 5);
  assert.equal(realLatency.avgResolutionMinutes, 30);

  // 5. Automation success / failure calculation
  const autoRates = computeAutomationRates({
    totalExecutions: 100,
    successfulExecutions: 80,
    failedExecutions: 10,
    skippedExecutions: 10,
  });
  assert.equal(autoRates.successRate, 80);
  assert.equal(autoRates.failureRate, 10);

  // 6. Export safety (formula injection neutralization) & CSV/Excel generation
  assert.equal(sanitizeSpreadsheetCell("=SUM(A1:A10)"), "'=SUM(A1:A10)");
  const csv = generateCsvExport(
    [
      { key: "name", label: "Name" },
      { key: "sent", label: "Sent" },
    ],
    [{ name: "=HYPERLINK(\"bad\")", sent: 42 }]
  );
  assert.ok(csv.includes("\"'=HYPERLINK"));
  const xls = generateExcelXmlExport(
    "Messages",
    [
      { key: "name", label: "Name" },
      { key: "sent", label: "Sent" },
    ],
    [{ name: "Welcome", sent: 42 }]
  );
  assert.ok(xls.includes("<Workbook"));
  assert.ok(xls.includes('<Data ss:Type="Number">42</Data>'));

  // 7. Validation bounds & RBAC permissions
  assert.equal(
    analyticsRangeQuerySchema.safeParse({ preset: "custom" }).success,
    false
  );
  assert.equal(
    getReportDataQuerySchema.safeParse({
      reportType: "MESSAGES",
      pageSize: 500,
    }).success,
    false
  );
  assert.equal(
    exportReportInputSchema.safeParse({
      reportType: "CONTACTS",
      maxRows: 10_000,
    }).success,
    false
  );

  const agentRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "AGENT")!;
  const analystRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ANALYST")!;
  const managerRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "MANAGER")!;
  const adminRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ADMIN")!;

  assert.equal(hasPermission(agentRole.permissions, "analytics.view"), false);
  assert.equal(hasPermission(agentRole.permissions, "reports.export"), false);
  assert.equal(hasPermission(analystRole.permissions, "analytics.view"), true);
  assert.equal(hasPermission(analystRole.permissions, "reports.analytics.view"), true);
  assert.equal(hasPermission(analystRole.permissions, "reports.team.view"), true);
  assert.equal(hasPermission(analystRole.permissions, "reports.export"), true);
  assert.equal(hasPermission(managerRole.permissions, "reports.export"), true);
  assert.equal(hasPermission(adminRole.permissions, "reports.export"), true);
});

test("Billing & SaaS Subscriptions: plans, GST invoices, payment webhook signatures, quota checks & RBAC", () => {
  // 1. Configurable plan hierarchy (FREE -> STARTER -> GROWTH -> BUSINESS -> ENTERPRISE)
  assert.equal(DEFAULT_CONFIGURABLE_PLANS.length, 5);
  assert.ok(PLAN_TIER_RANK.FREE < PLAN_TIER_RANK.STARTER);
  assert.ok(PLAN_TIER_RANK.STARTER < PLAN_TIER_RANK.GROWTH);
  assert.ok(PLAN_TIER_RANK.GROWTH < PLAN_TIER_RANK.BUSINESS);
  assert.ok(PLAN_TIER_RANK.BUSINESS < PLAN_TIER_RANK.ENTERPRISE);
  const ent = DEFAULT_CONFIGURABLE_PLANS.find((p) => p.code === "ENTERPRISE")!;
  assert.equal(ent.isCustomPricing, true);

  // 2. Billing & GSTIN / PIN Zod validation
  const validGstProfile = billingInfoSchema.safeParse({
    billingContact: "Aarav Mehta",
    billingEmail: "finance@acme.in",
    businessName: "Acme Corp",
    legalName: "Acme Technologies Pvt Ltd",
    gstin: "27ABCDE1234F1Z5",
    billingAddress: "Suite 402, BKC",
    state: "Maharashtra",
    pinCode: "400051",
    country: "India",
    currency: "INR (₹)",
    taxRatePercent: 18,
  });
  assert.equal(validGstProfile.success, true);

  const invalidGstProfile = billingInfoSchema.safeParse({
    billingContact: "Aarav Mehta",
    billingEmail: "finance@acme.in",
    businessName: "Acme Corp",
    gstin: "INVALID_GSTIN",
    billingAddress: "Suite 402, BKC",
    pinCode: "000001",
    country: "India",
    currency: "INR (₹)",
  });
  assert.equal(invalidGstProfile.success, false);

  assert.equal(
    createCheckoutSessionSchema.safeParse({
      planCode: "STARTER",
      billingInterval: "ANNUAL",
    }).success,
    true
  );

  // 3. GST tax breakdown & verified PAID invoice restriction
  const tax = calculateInvoiceTaxBreakdown({
    subtotal: 1499,
    taxRatePercent: 18,
  });
  assert.equal(tax.subtotal, 1499);
  assert.equal(tax.taxAmount, 269.82);
  assert.equal(tax.totalAmount, 1768.82);

  assert.throws(() =>
    buildVerifiedInvoiceHtmlDocument({
      id: "inv-draft",
      invoiceNumber: "CF-DRAFT-1",
      billingPeriod: "2026-12",
      subtotal: 1499,
      taxRatePercent: 18,
      taxAmount: 269.82,
      taxLabel: "GST",
      amount: 1768.82,
      currency: "INR",
      status: "PENDING",
      legalNameSnapshot: "Acme Pvt Ltd",
      gstinSnapshot: "27ABCDE1234F1Z5",
      stateSnapshot: "Maharashtra",
      pinCodeSnapshot: "400051",
      transactionRef: null,
      notes: null,
      lineItems: [{ description: "Starter Plan", quantity: "1", amount: 1499 }],
      issuedAt: "2026-12-03T10:00:00Z",
      dueAt: "2026-12-03T10:00:00Z",
      paidAt: null,
      canDownload: false,
    })
  );

  const paidHtml = buildVerifiedInvoiceHtmlDocument({
    id: "inv-paid",
    invoiceNumber: "CF-202612-ABCDEF",
    billingPeriod: "2026-12-03 -> 2027-01-02",
    subtotal: 1499,
    taxRatePercent: 18,
    taxAmount: 269.82,
    taxLabel: "GST",
    amount: 1768.82,
    currency: "INR",
    status: "PAID",
    legalNameSnapshot: "Acme Pvt Ltd",
    gstinSnapshot: "27ABCDE1234F1Z5",
    stateSnapshot: "Maharashtra",
    pinCodeSnapshot: "400051",
    transactionRef: "pay_123456",
    notes: null,
    lineItems: [{ description: "Starter Plan (MONTHLY)", quantity: "1", amount: 1499 }],
    issuedAt: "2026-12-03T10:00:00Z",
    dueAt: "2026-12-03T10:00:00Z",
    paidAt: "2026-12-03T10:05:00Z",
    canDownload: true,
  });
  assert.ok(paidHtml.includes("27ABCDE1234F1Z5"));
  assert.ok(paidHtml.includes("1768.82"));

  // 4. Payment config reports missing env safely; HMAC webhook signatures & normalizers
  const prevProvider = process.env.PAYMENT_PROVIDER;
  delete process.env.PAYMENT_PROVIDER;
  const cfgDisabled = getPaymentProviderConfig();
  assert.equal(cfgDisabled.configured, false);
  assert.ok(cfgDisabled.missingKeys.includes("PAYMENT_PROVIDER"));
  if (prevProvider !== undefined) process.env.PAYMENT_PROVIDER = prevProvider;

  const rzpSecret = "rzp_test_webhook_secret_123";
  const rzpBody = JSON.stringify({
    account_id: "acc_1",
    event: "payment.captured",
    created_at: 1733220000,
    payload: {
      payment: {
        entity: {
          id: "pay_999",
          order_id: "order_999",
          amount: 176882,
          currency: "INR",
          method: "upi",
          notes: {
            organizationId: "org-123",
            planCode: "STARTER",
            billingInterval: "MONTHLY",
          },
        },
      },
    },
  });
  const rzpSig = createHmac("sha256", rzpSecret).update(rzpBody).digest("hex");
  assert.equal(verifyRazorpayWebhookSignature(rzpBody, rzpSig, rzpSecret), true);
  assert.equal(verifyRazorpayWebhookSignature(rzpBody, "0".repeat(64), rzpSecret), false);
  const rzpNorm = normalizePaymentWebhookPayload("razorpay", rzpBody);
  assert.equal(rzpNorm.eventType, "PAYMENT_CAPTURED");
  assert.equal(rzpNorm.organizationId, "org-123");
  assert.equal(rzpNorm.amount, 1768.82);

  const stripeSecret = "whsec_test_123";
  const stripeTs = 1733220000;
  const stripeBody = JSON.stringify({
    id: "evt_1",
    type: "invoice.payment_failed",
    data: {
      object: {
        id: "in_1",
        subscription: "sub_1",
        amount_total: 399900,
        currency: "inr",
        last_payment_error: { message: "Card declined" },
        metadata: { organizationId: "org-456", planCode: "GROWTH" },
      },
    },
  });
  const stripeSigDigest = createHmac("sha256", stripeSecret)
    .update(`${stripeTs}.${stripeBody}`)
    .digest("hex");
  assert.equal(
    verifyStripeWebhookSignature(
      stripeBody,
      `t=${stripeTs},v1=${stripeSigDigest}`,
      stripeSecret,
      { nowSeconds: stripeTs + 10 }
    ),
    true
  );
  // Reject replay outside tolerance window
  assert.equal(
    verifyStripeWebhookSignature(
      stripeBody,
      `t=${stripeTs},v1=${stripeSigDigest}`,
      stripeSecret,
      { nowSeconds: stripeTs + 900 }
    ),
    false
  );
  const stripeNorm = normalizePaymentWebhookPayload("stripe", stripeBody);
  assert.equal(stripeNorm.eventType, "PAYMENT_FAILED");
  assert.equal(stripeNorm.failureReason, "Card declined");

  // 5. Subscription entitlement, grace period & quota enforcement calculations
  const now = new Date("2026-12-03T10:00:00Z");
  assert.equal(
    isSubscriptionEntitled({ status: "ACTIVE", gracePeriodEndsAt: null, now }),
    true
  );
  assert.equal(
    isSubscriptionEntitled({ status: "TRIALING", gracePeriodEndsAt: null, now }),
    true
  );
  assert.equal(
    isSubscriptionEntitled({
      status: "PAST_DUE",
      gracePeriodEndsAt: new Date("2026-12-05T10:00:00Z"),
      now,
    }),
    true
  );
  assert.equal(
    isSubscriptionEntitled({
      status: "PAST_DUE",
      gracePeriodEndsAt: new Date("2026-12-01T10:00:00Z"),
      now,
    }),
    false
  );
  assert.equal(
    isSubscriptionEntitled({ status: "CANCELLED", gracePeriodEndsAt: null, now }),
    false
  );

  const q80 = evaluateQuotaUtilization({ used: 400, limit: 500, requestedDelta: 50 });
  assert.equal(q80.allowed, true);
  assert.equal(q80.warningReached, true);
  assert.equal(q80.remaining, 100);

  const qOver = evaluateQuotaUtilization({ used: 490, limit: 500, requestedDelta: 20 });
  assert.equal(qOver.allowed, false);

  // 6. RBAC billing permissions
  const agentRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "AGENT")!;
  const analystRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ANALYST")!;
  const managerRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "MANAGER")!;
  const adminRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ADMIN")!;

  assert.equal(hasPermission(agentRole.permissions, "billing.view"), false);
  assert.equal(hasPermission(analystRole.permissions, "billing.manage"), false);
  assert.equal(hasPermission(managerRole.permissions, "billing.view"), true);
  assert.equal(hasPermission(managerRole.permissions, "billing.manage"), true);
  assert.equal(hasPermission(adminRole.permissions, "billing.manage"), true);
});

test("Phase 10 Security Hardening: CSRF origin checks, SSRF blockers, open redirects, upload guards, CSV injection & rate limits", async () => {
  // 1. CSRF / Origin / Referer / Sec-Fetch-Site validation
  assert.equal(
    isSameOriginHost(null, "app.connectflow.io", "https://app.connectflow.io", {
      secFetchSite: "cross-site",
    }),
    false
  );
  assert.equal(
    isSameOriginHost(null, "app.connectflow.io", "https://app.connectflow.io", {
      refererHeader: "https://evil.example.com/attack.html",
      secFetchSite: "same-site",
    }),
    false
  );
  assert.equal(
    isSameOriginHost(null, "app.connectflow.io", "https://app.connectflow.io", {
      refererHeader: "https://app.connectflow.io/dashboard",
      secFetchSite: "same-origin",
    }),
    true
  );
  assert.equal(
    isSameOriginHost("https://evil.com", "app.connectflow.io", "https://app.connectflow.io"),
    false
  );

  // 2. SSRF Protection on Webhooks & Public URLs
  const ssrfTargets = [
    "https://localhost/webhook",
    "https://127.0.0.1/webhook",
    "https://169.254.169.254/latest/meta-data/",
    "https://10.0.0.12/internal",
    "https://172.16.5.4/internal",
    "https://192.168.1.50/router",
    "https://0x7f000001/hex-loopback",
    "https://[::1]/ipv6-loopback",
    "https://[::ffff:127.0.0.1]/v4-mapped",
    "https://user:pass@hooks.example.com/hook",
    "http://hooks.example.com/insecure-scheme",
    "https://redis/internal-service",
  ];
  for (const target of ssrfTargets) {
    assert.equal(
      isSafePublicHttpsUrl(target),
      false,
      `Expected SSRF target to be rejected: ${target}`
    );
  }
  assert.equal(isPrivateOrReservedHost("metadata.google.internal"), true);
  assert.equal(isSafePublicHttpsUrl("https://hooks.acme.com/whatsapp"), true);

  assert.equal(
    webhookFormSchema.safeParse({
      name: "Cloud Metadata Probe",
      endpointUrl: "https://169.254.169.254/latest/meta-data/",
      enabled: true,
    }).success,
    false
  );
  assert.equal(
    webhookFormSchema.safeParse({
      name: "Production CRM Webhook",
      endpointUrl: "https://webhooks.acme-crm.com/connectflow",
      enabled: true,
    }).success,
    true
  );

  // 3. Open Redirect validation on checkout redirects
  assert.equal(
    resolveSafeSameOriginRedirectUrl(
      "/dashboard/billing?ok=1",
      "https://app.connectflow.io",
      "/dashboard/billing"
    ),
    "https://app.connectflow.io/dashboard/billing?ok=1"
  );
  assert.equal(
    resolveSafeSameOriginRedirectUrl(
      "https://app.connectflow.io/dashboard/billing?paid=true",
      "https://app.connectflow.io",
      "/dashboard/billing"
    ),
    "https://app.connectflow.io/dashboard/billing?paid=true"
  );
  assert.throws(() =>
    resolveSafeSameOriginRedirectUrl(
      "https://evil.com/phishing",
      "https://app.connectflow.io",
      "/dashboard/billing"
    )
  );
  assert.throws(() =>
    resolveSafeSameOriginRedirectUrl(
      "//evil.com/protocol-relative",
      "https://app.connectflow.io",
      "/dashboard/billing"
    )
  );

  // 4. Logo SVG XSS & Media attachment validation
  assert.equal(
    isSafeLogoDataUrlOrHttps("data:image/svg+xml;base64,PHN2Zy8+"),
    false
  );
  assert.equal(isSafeLogoDataUrlOrHttps("javascript:alert(1)"), false);
  assert.equal(isSafeLogoDataUrlOrHttps("https://127.0.0.1/logo.png"), false);
  assert.equal(
    isSafeLogoDataUrlOrHttps("data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=="),
    true
  );

  assert.equal(
    validateWhatsAppMediaAttachment({
      fileName: "payload.svg",
      mimeType: "image/svg+xml",
    }).valid,
    false
  );
  assert.equal(
    validateWhatsAppMediaAttachment({
      fileName: "malware.exe",
      mimeType: "application/x-msdownload",
    }).valid,
    false
  );
  assert.equal(
    sendMediaMessageSchema.safeParse({
      conversationId: "550e8400-e29b-41d4-a716-446655440000",
      mediaType: "DOCUMENT",
      fileName: "phish.html",
      mimeType: "text/html",
      fileSize: 1024,
      mediaUrl: "https://cdn.acme.com/phish.html",
    }).success,
    false
  );
  assert.equal(
    sendMediaMessageSchema.safeParse({
      conversationId: "550e8400-e29b-41d4-a716-446655440000",
      mediaType: "DOCUMENT",
      fileName: "brochure.pdf",
      mimeType: "application/pdf",
      fileSize: 2048,
      mediaUrl: "https://cdn.acme.com/brochure.pdf",
    }).success,
    true
  );

  // 5. CSV Formula Injection (CWE-1236) neutralization
  const injectedCsv = buildContactsCsv([
    {
      id: "c1",
      name: "=CMD|' /C calc'!A0",
      countryCode: "+91",
      phone: "9876543210",
      email: "test@example.com",
      company: "@SUM(1+1)",
      city: "-2+3",
      country: "India",
      tags: ["VIP"],
      groupIds: [],
      optInStatus: "opted_in",
      optInSource: "Web",
      optInUpdatedAt: "2026-12-01",
      leadStatus: "new",
      createdAt: "2026-12-01",
      lastInteractionAt: "2026-12-01",
      notes: [],
      activities: [],
    },
  ]);
  assert.ok(injectedCsv.includes(`"'=CMD|' /C calc'!A0"`));
  assert.ok(injectedCsv.includes(`"'@SUM(1+1)"`));
  assert.ok(injectedCsv.includes(`"'-2+3"`));

  // 6. Webhook HMAC validation rejects tampered payload & invalid signatures
  const secret = "test_webhook_secret_32bytes_value";
  const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
  const validSig = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  assert.equal(verifyMetaWebhookSignature(body, validSig, secret), true);
  assert.equal(verifyMetaWebhookSignature(body + " ", validSig, secret), false);
  assert.equal(verifyMetaWebhookSignature(body, null, secret), false);

  // 7. Distributed rate limiter enforcement
  const key = `phase10:rl:${randomBytes(6).toString("hex")}`;
  const r1 = await checkRateLimitDistributed(key, 2, 60_000);
  const r2 = await checkRateLimitDistributed(key, 2, 60_000);
  const r3 = await checkRateLimitDistributed(key, 2, 60_000);
  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
});

test("Phase 11 API & Webhooks: API key lifecycle, scopes, HMAC timestamped signing, replay & retry logic, OpenAPI & RBAC", () => {
  // 1. API key prefix masking & status lifecycle
  const rawKey = generateSecureToken("cf_live");
  assert.ok(rawKey.startsWith("cf_live_"));
  const prefix = formatMaskedApiKeyPrefix(rawKey);
  assert.ok(prefix.includes("••••"));
  assert.notEqual(prefix, rawKey);
  assert.equal(sha256Hex(rawKey).length, 64);

  const pastDate = new Date(Date.now() - 60_000);
  const futureDate = resolveApiKeyExpiryDate("30_days");
  assert.ok(futureDate && futureDate.getTime() > Date.now());
  assert.equal(resolveApiKeyExpiryDate("never"), null);

  assert.equal(
    resolveApiKeyStatus({ revokedAt: null, expiresAt: futureDate }),
    "ACTIVE"
  );
  assert.equal(
    resolveApiKeyStatus({ revokedAt: new Date(), expiresAt: futureDate }),
    "REVOKED"
  );
  assert.equal(
    resolveApiKeyStatus({ revokedAt: null, expiresAt: pastDate }),
    "EXPIRED"
  );

  // 2. Scope validation & permission mapping
  assert.equal(
    createApiKeySchema.safeParse({
      name: "ERP Sync Key",
      expiration: "90_days",
      permissions: ["contacts.read", "messages.send"],
    }).success,
    true
  );
  assert.equal(
    createApiKeySchema.safeParse({
      name: "Bad Scope Key",
      expiration: "90_days",
      permissions: ["superadmin.root"],
    }).success,
    false
  );

  const perms = buildSystemActorPermissionsForApiKey(["contacts.read", "messages.send"]);
  assert.ok(perms.includes("contacts.view"));
  assert.ok(perms.includes("inbox.messages.send"));
  assert.equal(perms.includes("contacts.delete"), false);

  // 3. Outbound webhook signing & replay window tolerance
  const signingSecret = generateSecureToken("whsec");
  const payload = JSON.stringify({
    id: "evt_01",
    event: "contact.created",
    data: { contactId: "c_123" },
  });
  const nowSec = 1_800_000_000;
  const { signatureHeader } = signConnectFlowWebhookPayload(
    payload,
    signingSecret,
    nowSec
  );

  assert.equal(
    verifyConnectFlowWebhookSignature(payload, signatureHeader, signingSecret, {
      nowSeconds: nowSec + 60,
      toleranceSeconds: 300,
    }),
    true
  );
  // Reject stale replay beyond 300s tolerance
  assert.equal(
    verifyConnectFlowWebhookSignature(payload, signatureHeader, signingSecret, {
      nowSeconds: nowSec + 450,
      toleranceSeconds: 300,
    }),
    false
  );
  // Reject tampered body
  assert.equal(
    verifyConnectFlowWebhookSignature(`${payload} `, signatureHeader, signingSecret, {
      nowSeconds: nowSec + 10,
      toleranceSeconds: 300,
    }),
    false
  );

  // 4. Webhook schema SSRF & Event Catalog checks
  assert.equal(CONNECTFLOW_WEBHOOK_EVENT_CATALOG.length >= 16, true);
  assert.equal(
    createWebhookEndpointSchema.safeParse({
      name: "Analytics Receiver",
      endpointUrl: "https://webhooks.partner-app.com/connectflow",
      events: ["contact.created", "message.delivered", "payment.succeeded"],
      enabled: true,
    }).success,
    true
  );
  assert.equal(
    createWebhookEndpointSchema.safeParse({
      name: "Internal Metadata Probe",
      endpointUrl: "https://169.254.169.254/latest/meta-data",
      events: ["contact.created"],
      enabled: true,
    }).success,
    false
  );
  assert.equal(
    updateWebhookEventsSchema.safeParse({
      id: "550e8400-e29b-41d4-a716-446655440000",
      events: ["unknown.event"],
    }).success,
    false
  );

  // 5. Delivery status classification & exponential backoff with jitter
  assert.deepEqual(classifyWebhookResponseStatus(200), {
    delivered: true,
    retryable: false,
  });
  assert.deepEqual(classifyWebhookResponseStatus(429), {
    delivered: false,
    retryable: true,
  });
  assert.deepEqual(classifyWebhookResponseStatus(503), {
    delivered: false,
    retryable: true,
  });
  assert.deepEqual(classifyWebhookResponseStatus(404), {
    delivered: false,
    retryable: false,
  });
  assert.deepEqual(classifyWebhookResponseStatus(302), {
    delivered: false,
    retryable: false,
  });

  const delayA1 = calculateWebhookRetryDelayMs(1, 250);
  const delayA3 = calculateWebhookRetryDelayMs(3, 250);
  assert.equal(delayA1, 5250);
  assert.equal(delayA3, 20250);

  // 6. OpenAPI specification & RBAC permission checks
  const spec = buildConnectFlowOpenApiSpec("https://app.connectflow.io");
  assert.equal(spec.openapi, "3.1.0");
  assert.ok(spec.paths["/contacts"]);
  assert.ok(spec.paths["/messages"]);
  assert.ok(spec.paths["/campaigns"]);

  const adminRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ADMIN")!;
  const agentRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "AGENT")!;
  assert.equal(hasPermission(adminRole.permissions, "integrations.api.manage"), true);
  assert.equal(hasPermission(adminRole.permissions, "integrations.webhooks.manage"), true);
  assert.equal(hasPermission(agentRole.permissions, "integrations.api.manage"), false);
  assert.equal(hasPermission(agentRole.permissions, "integrations.webhooks.manage"), false);
});

test("Phase 12 Production Infrastructure: runtime env validation, secret checks, and log redaction", () => {
  // 1. Rejects missing DB, weak AUTH_SECRET, zero ENCRYPTION_KEY, HTTP/localhost URL in production
  const badProd = validateRuntimeEnvironment({
    NODE_ENV: "production",
    DATABASE_URL: "invalid-db",
    AUTH_SECRET: "short",
    ENCRYPTION_KEY: "0000000000000000000000000000000000000000000000000000000000000000",
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    REDIS_URL: "http://not-redis:6379",
    PAYMENT_PROVIDER: "stripe",
  });
  assert.equal(badProd.valid, false);
  assert.ok(badProd.errors.some((e) => e.key === "DATABASE_URL"));
  assert.ok(badProd.errors.some((e) => e.key === "AUTH_SECRET"));
  assert.ok(badProd.errors.some((e) => e.key === "ENCRYPTION_KEY"));
  assert.ok(badProd.errors.some((e) => e.key === "NEXT_PUBLIC_APP_URL"));
  assert.ok(badProd.errors.some((e) => e.key === "REDIS_URL"));
  assert.ok(badProd.errors.some((e) => e.key === "PAYMENT_*"));

  // 2. Accepts valid production configuration
  const validProd = validateRuntimeEnvironment({
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://user:pass@db.example.com:5432/connectflow?sslmode=require",
    AUTH_SECRET: "9f8e7d6c5b4a39281726354453627180a1b2c3d4e5f6",
    ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    NEXT_PUBLIC_APP_URL: "https://app.connectflow.io",
    REDIS_URL: "rediss://default:secret@redis.example.com:6380",
    WHATSAPP_API_VERSION: "v21.0",
    WHATSAPP_ACCESS_TOKEN: "EAAB_live_token",
    WHATSAPP_APP_SECRET: "wa_app_secret",
    WHATSAPP_VERIFY_TOKEN: "wa_verify_token",
    WHATSAPP_BUSINESS_ACCOUNT_ID: "123456789",
    WHATSAPP_PHONE_NUMBER_ID: "987654321",
    PAYMENT_PROVIDER: "stripe",
    PAYMENT_API_SECRET: "sk_test_example",
    PAYMENT_WEBHOOK_SECRET: "whsec_example",
  });
  assert.equal(validProd.valid, true);
  assert.equal(validProd.errors.length, 0);
  assert.equal(validProd.subsystems.database, true);
  assert.equal(validProd.subsystems.redis, true);
  assert.equal(validProd.subsystems.whatsapp, true);
  assert.equal(validProd.subsystems.payments, true);

  // 3. Log sanitization redacts secrets, Bearer tokens, and connection strings
  const sanitized = sanitizeLogMeta({
    authorization: "Bearer cf_live_secret123",
    accessToken: "EAAB_super_secret",
    msg: "Failed connecting to postgres://admin:superpass@db.prisma.io:5432/postgres using cf_live_abc123 and EAAAbCdEfGhIjKlMnOpQrStUvWxYz",
  }) as Record<string, string>;
  assert.equal(sanitized.authorization, "[REDACTED]");
  assert.equal(sanitized.accessToken, "[REDACTED]");
  assert.equal(sanitized.msg.includes("superpass"), false);
  assert.equal(sanitized.msg.includes("cf_live_abc123"), false);
  assert.equal(sanitized.msg.includes("EAAAbCdEfGhIjKlMnOpQrStUvWxYz"), false);
});

function buildMockSessionCtx(
  overrides?: Partial<AuthSessionContext>
): AuthSessionContext {
  const adminRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ADMIN")!;
  return {
    sessionId: "sess-test-1",
    userId: "user-test-1",
    userName: "Admin User",
    userEmail: "admin@arthovista.example",
    organizationId: "org-arthovista-test",
    organizationName: "ArthoVista",
    organizationSlug: "arthovista-mxn1xxey",
    workspaceId: "ws-1",
    workspaceName: "Main Workspace",
    memberId: "mem-1",
    roleIds: ["role-admin"],
    roleNames: ["ADMIN"],
    permissions: [...adminRole.permissions],
    memberships: [],
    ipAddress: "127.0.0.1",
    userAgent: "node-test",
    ...overrides,
  };
}

test("WhatsApp Phase 1.1: /api/whatsapp/test enforces auth, RBAC, rate limiting, validation, and log redaction", async () => {
  const makeReq = (body: Record<string, unknown>) =>
    new NextRequest("http://localhost:3000/api/whatsapp/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const envStub = () => ({
    apiVersion: "v27.0",
    accessToken: "EAAB_FAKE_TEST_TOKEN_DO_NOT_LOG",
    phoneNumberId: "1513317695204863",
  });

  // 1. Unauthenticated request rejected with 401 and fetch never called
  let fetchCalled = false;
  const unauthRes = await handleWhatsAppTestPost(
    makeReq({ to: "918445646300" }),
    {
      getSessionContext: async () => null,
      getEnv: envStub,
      fetch: (async () => {
        fetchCalled = true;
        return new Response("{}");
      }) as typeof fetch,
    }
  );
  assert.equal(unauthRes.status, 401);
  assert.equal(fetchCalled, false);

  // 2. RBAC rejection for AGENT / ANALYST lacking whatsapp.manage
  const agentRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "AGENT")!;
  const forbiddenRes = await handleWhatsAppTestPost(
    makeReq({ to: "918445646300" }),
    {
      getSessionContext: async () => ({
        userId: "u-agent",
        organizationId: "org-1",
        roleNames: ["AGENT"],
        permissions: [...agentRole.permissions],
      }),
      getEnv: envStub,
    }
  );
  assert.equal(forbiddenRes.status, 403);

  // 3. Distributed rate limiting enforces 429 with Retry-After
  const adminRole = DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === "ADMIN")!;
  const rateLimitedRes = await handleWhatsAppTestPost(
    makeReq({ to: "918445646300" }),
    {
      getSessionContext: async () => ({
        userId: "u-admin",
        organizationId: "org-1",
        roleNames: ["ADMIN"],
        permissions: [...adminRole.permissions],
      }),
      checkRateLimit: async () => ({
        allowed: false,
        remaining: 0,
        retryAfterSeconds: 42,
      }),
      getEnv: envStub,
    }
  );
  assert.equal(rateLimitedRes.status, 429);
  assert.equal(rateLimitedRes.headers.get("Retry-After"), "42");

  // 4. Rejects invalid recipient and preserves working test delivery + redacts secrets from errors/logs
  const badRecipientRes = await handleWhatsAppTestPost(
    makeReq({ to: "not-a-phone" }),
    {
      getSessionContext: async () => ({
        userId: "u-admin",
        organizationId: "org-1",
        roleNames: ["ADMIN"],
        permissions: [...adminRole.permissions],
      }),
      checkRateLimit: async () => ({
        allowed: true,
        remaining: 9,
        retryAfterSeconds: 0,
      }),
      getEnv: envStub,
    }
  );
  assert.equal(badRecipientRes.status, 400);

  const capturedLogs: Array<Record<string, unknown>> = [];
  const okRes = await handleWhatsAppTestPost(
    makeReq({
      to: "+91 84456 46300",
      type: "template",
      templateName: "hello_world",
      languageCode: "en_US",
    }),
    {
      getSessionContext: async () => ({
        userId: "u-admin",
        organizationId: "org-1",
        roleNames: ["ADMIN"],
        permissions: [...adminRole.permissions],
      }),
      checkRateLimit: async () => ({
        allowed: true,
        remaining: 9,
        retryAfterSeconds: 0,
      }),
      getEnv: envStub,
      log: (_lvl, event, meta) => {
        capturedLogs.push({ event, ...meta });
      },
      fetch: (async () =>
        new Response(
          JSON.stringify({
            messaging_product: "whatsapp",
            messages: [{ id: "wamid.TEST_123" }],
          }),
          { status: 200 }
        )) as typeof fetch,
    }
  );
  assert.equal(okRes.status, 200);
  const okJson = (await okRes.json()) as { messages?: Array<{ id: string }> };
  assert.equal(okJson.messages?.[0]?.id, "wamid.TEST_123");
  assert.equal(
    JSON.stringify(capturedLogs).includes("EAAB_FAKE_TEST_TOKEN_DO_NOT_LOG"),
    false
  );

  // 5. Redaction strips access tokens in error messages
  const redacted = redactWhatsAppSecrets(
    "Bearer EAAB_FAKE_TEST_TOKEN_DO_NOT_LOG failed?access_token=abc123",
    ["EAAB_FAKE_TEST_TOKEN_DO_NOT_LOG"]
  );
  assert.equal(redacted.includes("EAAB_FAKE_TEST_TOKEN_DO_NOT_LOG"), false);
  assert.equal(redacted.includes("abc123"), false);

  // 6. Non-2xx Meta error logs capture code, error_subcode, message, and fbtrace_id safely without tokens or full phone numbers
  const errorLogs: Array<{ level: string; event: string; meta?: Record<string, unknown> }> = [];
  const errRes = await handleWhatsAppTestPost(
    makeReq({
      to: "+91 98765 43210",
      type: "template",
      templateName: "hello_world",
      languageCode: "en_US",
    }),
    {
      getSessionContext: async () => ({
        userId: "u-admin",
        organizationId: "org-1",
        roleNames: ["ADMIN"],
        permissions: [...adminRole.permissions],
      }),
      checkRateLimit: async () => ({
        allowed: true,
        remaining: 9,
        retryAfterSeconds: 0,
      }),
      getEnv: envStub,
      log: (level, event, meta) => {
        errorLogs.push({ level, event, meta });
      },
      fetch: (async () =>
        new Response(
          JSON.stringify({
            error: {
              message:
                "(#131030) Recipient +919876543210 not in allowed list for Bearer EAAB_FAKE_TEST_TOKEN_DO_NOT_LOG",
              type: "OAuthException",
              code: 131030,
              error_subcode: 2494010,
              fbtrace_id: "TRACE_META_ERR_001",
            },
          }),
          { status: 400 }
        )) as typeof fetch,
    }
  );
  assert.equal(errRes.status, 400);
  const errJson = (await errRes.json()) as {
    error?: {
      code?: number;
      error_subcode?: number;
      fbtrace_id?: string;
      message?: string;
      type?: string;
    };
  };
  assert.equal(errJson.error?.code, 131030);
  assert.equal(errJson.error?.error_subcode, 2494010);
  assert.equal(errJson.error?.fbtrace_id, "TRACE_META_ERR_001");
  assert.equal(errJson.error?.type, "OAuthException");

  const warnLog = errorLogs.find((l) => l.event === "whatsapp.test.response");
  assert.ok(warnLog);
  assert.equal(warnLog.level, "warn");
  assert.equal(warnLog.meta?.status, 400);
  assert.equal(warnLog.meta?.errorCode, 131030);
  assert.equal(warnLog.meta?.errorSubcode, 2494010);
  assert.equal(warnLog.meta?.fbtraceId, "TRACE_META_ERR_001");
  assert.equal(warnLog.meta?.to, "********3210");
  assert.equal(
    String(warnLog.meta?.errorMessage).includes("(#131030)"),
    true
  );
  const serializedLog = JSON.stringify(warnLog);
  assert.equal(serializedLog.includes("EAAB_FAKE_TEST_TOKEN_DO_NOT_LOG"), false);
  assert.equal(serializedLog.includes("919876543210"), false);
});

test("WhatsApp Phase 1.2: account creation prevents duplicates and update succeeds without quota enforcement", async () => {
  const ctx = buildMockSessionCtx();

  // 1. Duplicate WABA creation is rejected
  await assert.rejects(
    () =>
      createWhatsAppAccountForSession(
        ctx,
        {
          portfolioId: "1773343420468885",
          wabaId: "1093089743753798",
          businessName: "ArthoVista",
          countryCode: "+91",
          phoneNumber: "8445646300",
          displayName: "ArthoVista",
          phoneNumberId: "1513317695204863",
          validateOnCreate: false,
        },
        {
          findByWabaInOrg: async () => ({
            id: "wa-existing",
            businessName: "ArthoVista",
            businessPortfolioId: "1773343420468885",
            wabaId: "1093089743753798",
          }),
        }
      ),
    /already registered/i
  );

  // 2. Updating/disconnecting/rotating token succeeds without running creation quota check
  let updatePersisted = false;
  const previousKey = process.env.ENCRYPTION_KEY;
  process.env.ENCRYPTION_KEY = TEST_AES_KEY;
  try {
    const updated = await updateWhatsAppAccountForSession(
      ctx,
      {
        id: "wa-existing",
        businessName: "ArthoVista Updated",
        accessToken: "EAAB_ROTATED_TEST_TOKEN",
        status: "DISCONNECTED",
      },
      {
        findExisting: async () => ({
          id: "wa-existing",
          businessName: "ArthoVista",
          status: "CONNECTED",
          phoneNumbers: [{ id: "ph-1" }],
        }),
        persistUpdate: async (params) => {
          updatePersisted = true;
          assert.equal(params.businessName, "ArthoVista Updated");
          assert.equal(params.status, "DISCONNECTED");
          assert.ok(params.encryptedToken);
          assert.notEqual(params.encryptedToken, "EAAB_ROTATED_TEST_TOKEN");
          assert.equal(
            decryptSecret(params.encryptedToken!),
            "EAAB_ROTATED_TEST_TOKEN"
          );
        },
        recordAudit: async () => {},
      }
    );
    assert.equal(updated.id, "wa-existing");
    assert.equal(updatePersisted, true);
  } finally {
    if (previousKey === undefined) delete process.env.ENCRYPTION_KEY;
    else process.env.ENCRYPTION_KEY = previousKey;
  }
});

test("WhatsApp Phase 1.3: Contacts to Inbox persists server UUID conversation instead of fake local IDs", async () => {
  const realUuid = "912a34b5-6c7d-4e8f-9a0b-1234567890ab";

  hydrateCrmStoreFromServer(null, true);
  try {
    // 1. Sync client-only helper refuses fake creation in DB-backed mode
    assert.throws(
      () => crmActions.openOrCreateConversationForContact("contact-no-thread"),
      /Database-backed workspaces must await/i
    );

    // 2. Server-backed helper awaits server action and returns persisted UUID
    const resolvedId = await crmActions.openOrCreateServerConversationForContact(
      "contact-1",
      async ({ contactId }) => {
        assert.equal(contactId, "contact-1");
        return { success: true, data: { id: realUuid } };
      }
    );
    assert.equal(resolvedId, realUuid);

    // 3. Server error propagates cleanly without navigating
    await assert.rejects(
      () =>
        crmActions.openOrCreateServerConversationForContact(
          "contact-missing",
          async () => ({
            success: false,
            error: "Contact not found in active workspace.",
          })
        ),
      /Contact not found in active workspace/i
    );
  } finally {
    hydrateCrmStoreFromServer(null, false);
  }
});

test("WhatsApp Phase 1.5: Webhook organization resolution routes strictly via DB records and never falls back to connectflow-dev", async () => {
  // 1. Matched phone number resolves owning org cleanly
  const matched = await resolveWebhookTargetAccount(
    {
      wabaId: "1093089743753798",
      phoneNumberId: "1513317695204863",
    },
    {
      findPhoneNumberByMetaId: async () => ({
        whatsappAccount: {
          id: "wa-artho-1",
          organizationId: "arthovista-mxn1xxey",
          wabaId: "1093089743753798",
          status: "CONNECTED",
        },
      }),
      findAccountByWabaId: async () => null,
    }
  );
  assert.deepEqual(matched, {
    organizationId: "arthovista-mxn1xxey",
    whatsappAccountId: "wa-artho-1",
  });

  // 2. Unknown phoneNumberId returns null safely (even if WABA ID exists)
  const unknownPhone = await resolveWebhookTargetAccount(
    {
      wabaId: "1093089743753798",
      phoneNumberId: "999999999999999",
    },
    {
      findPhoneNumberByMetaId: async () => null,
      findAccountByWabaId: async () => ({
        id: "wa-artho-1",
        organizationId: "arthovista-mxn1xxey",
        wabaId: "1093089743753798",
        status: "CONNECTED",
      }),
    }
  );
  assert.equal(unknownPhone, null);

  // 3. Disconnected account returns null safely
  const disconnected = await resolveWebhookTargetAccount(
    {
      wabaId: "1093089743753798",
      phoneNumberId: "1513317695204863",
    },
    {
      findPhoneNumberByMetaId: async () => ({
        whatsappAccount: {
          id: "wa-artho-1",
          organizationId: "arthovista-mxn1xxey",
          wabaId: "1093089743753798",
          status: "DISCONNECTED",
        },
      }),
      findAccountByWabaId: async () => null,
    }
  );
  assert.equal(disconnected, null);
});

test("WhatsApp Phase 2 & 2B: .env test account registration enforces ADMIN RBAC, encrypts tokens, prevents duplicates, and resolves outbound credentials", async () => {
  const previousKey = process.env.ENCRYPTION_KEY;
  process.env.ENCRYPTION_KEY = TEST_AES_KEY;

  try {
    const managerRole = DEFAULT_ROLE_DEFINITIONS.find(
      (r) => r.name === "MANAGER"
    )!;
    // 1. Non-ADMIN (even MANAGER) rejected from .env test account registration
    await assert.rejects(
      () =>
        connectConfiguredTestAccountForSession(
          buildMockSessionCtx({
            roleNames: ["MANAGER"],
            permissions: [...managerRole.permissions],
          })
        ),
      /Only workspace ADMIN users/i
    );

    // 2. ADMIN registration validates via MetaWhatsAppClient, encrypts token, saves records, and never returns secret token
    let storedEncryptedToken = "";
    const registered = await connectConfiguredTestAccountForSession(
      buildMockSessionCtx({ organizationId: "arthovista-mxn1xxey" }),
      {
        getEnvStatus: () => ({
          baseUrl: "https://graph.facebook.com",
          apiVersion: "v27.0",
          apiVersionValid: true,
          hasAccessToken: true,
          hasAppSecret: true,
          hasVerifyToken: true,
          hasBusinessAccountId: true,
          hasPhoneNumberId: true,
          defaultCountryCode: "+91",
          webhookCallbackUrl: "http://localhost:3000/api/webhooks/whatsapp",
          isConfigured: true,
          missingVariables: [],
        }),
        getTestAccountEnv: () => ({
          apiVersion: "v27.0",
          accessToken: "EAAB_TEST_ENV_SECRET_TOKEN_XYZ",
          wabaId: "1093089743753798",
          phoneNumberId: "1513317695204863",
          portfolioId: "1773343420468885",
          businessName: "ArthoVista Meta Test",
        }),
        findByWabaInOrg: async () => null,
        findByPhoneNumberId: async () => null,
        createMetaClient: () => ({
          getPhoneNumberInfo: async () => ({
            id: "1513317695204863",
            display_phone_number: "+1 555 019 2834",
            verified_name: "ArthoVista Test Number",
            quality_rating: "GREEN",
          }),
          getBusinessAccountInfo: async () => ({
            id: "1093089743753798",
            name: "ArthoVista Test WABA",
          }),
        }),
        assertQuota: async () => {},
        createRecord: async (params) => {
          assert.equal(params.organizationId, "arthovista-mxn1xxey");
          assert.equal(params.portfolioId, "1773343420468885");
          assert.equal(params.wabaId, "1093089743753798");
          assert.equal(params.phoneNumberId, "1513317695204863");
          assert.ok(params.encryptedAccessToken);
          assert.notEqual(
            params.encryptedAccessToken,
            "EAAB_TEST_ENV_SECRET_TOKEN_XYZ"
          );
          storedEncryptedToken = params.encryptedAccessToken!;
          return {
            id: "wa-test-created-1",
            status: "PENDING_SETUP",
          } as Awaited<
            ReturnType<
              typeof import("../features/whatsapp-accounts/repositories/whatsapp-account.repository").createWhatsAppAccountRecord
            >
          >;
        },
        validateAndSync: async () => ({
          configured: true,
          valid: true,
          status: "CONNECTED",
          phoneInfo: {
            id: "1513317695204863",
            display_phone_number: "+1 555 019 2834",
            verified_name: "ArthoVista Test Number",
          },
        }),
        recordAudit: async () => {},
      }
    );

    assert.equal(registered.id, "wa-test-created-1");
    assert.equal(registered.status, "CONNECTED");
    assert.equal(registered.alreadyRegistered, false);
    assert.equal(
      JSON.stringify(registered).includes("EAAB_TEST_ENV_SECRET_TOKEN_XYZ"),
      false
    );
    assert.equal(
      decryptSecret(storedEncryptedToken),
      "EAAB_TEST_ENV_SECRET_TOKEN_XYZ"
    );

    // 3. Duplicate registration in same org re-validates existing record without inserting duplicate
    let createCalledSecondTime = false;
    const duplicateSafe = await connectConfiguredTestAccountForSession(
      buildMockSessionCtx({ organizationId: "arthovista-mxn1xxey" }),
      {
        getEnvStatus: () => ({
          baseUrl: "https://graph.facebook.com",
          apiVersion: "v27.0",
          apiVersionValid: true,
          hasAccessToken: true,
          hasAppSecret: true,
          hasVerifyToken: true,
          hasBusinessAccountId: true,
          hasPhoneNumberId: true,
          defaultCountryCode: "+91",
          webhookCallbackUrl: "http://localhost:3000/api/webhooks/whatsapp",
          isConfigured: true,
          missingVariables: [],
        }),
        getTestAccountEnv: () => ({
          apiVersion: "v27.0",
          accessToken: "EAAB_TEST_ENV_SECRET_TOKEN_XYZ",
          wabaId: "1093089743753798",
          phoneNumberId: "1513317695204863",
          portfolioId: "1773343420468885",
          businessName: "ArthoVista Meta Test",
        }),
        findByWabaInOrg: async () => ({
          id: "wa-test-created-1",
          businessName: "ArthoVista Test WABA",
          businessPortfolioId: "1773343420468885",
          wabaId: "1093089743753798",
        }),
        findByPhoneNumberId: async () => null,
        createRecord: async () => {
          createCalledSecondTime = true;
          throw new Error("Should not create duplicate record");
        },
        validateAndSync: async () => ({
          configured: true,
          valid: true,
          status: "CONNECTED",
        }),
        recordAudit: async () => {},
      }
    );
    assert.equal(duplicateSafe.alreadyRegistered, true);
    assert.equal(createCalledSecondTime, false);

    // 4. Outbound credential resolution & queue fallback account ID resolution
    const resolvedCreds = await resolveAccountCredentials(
      "arthovista-mxn1xxey",
      "wa-test-created-1",
      {
        findAccountById: async () => ({
          id: "wa-test-created-1",
          wabaId: "1093089743753798",
          status: "CONNECTED",
          phoneNumbers: [{ phoneNumberId: "1513317695204863" }],
          credentials: [{ encryptedAccessToken: storedEncryptedToken }],
        }),
      }
    );
    assert.ok(resolvedCreds);
    assert.equal(resolvedCreds.source, "account_credentials");
    assert.equal(resolvedCreds.phoneNumberId, "1513317695204863");
    assert.equal(resolvedCreds.accessToken, "EAAB_TEST_ENV_SECRET_TOKEN_XYZ");

    const queueAccountId = await resolveEffectiveOutboundAccountId(
      {
        organizationId: "arthovista-mxn1xxey",
        messageAccountId: null,
        conversationAccountId: null,
      },
      async () => ({ id: "wa-test-created-1" })
    );
    assert.equal(queueAccountId, "wa-test-created-1");
  } finally {
    if (previousKey === undefined) delete process.env.ENCRYPTION_KEY;
    else process.env.ENCRYPTION_KEY = previousKey;
  }
});
