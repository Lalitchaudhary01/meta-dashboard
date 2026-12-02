import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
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
  hasPermission,
  isDisallowedRoleName,
  preventsSelfAdminLockout,
} from "../lib/permissions/rbac";
import { checkRateLimit } from "../server/middleware/rate-limit";
import { filterEligibleMarketingRecipients } from "../features/contacts/services/consent.helpers";
import { normalizePhoneE164 } from "../server/integrations/meta-whatsapp.service";
import { isServiceWindowActive } from "../features/inbox/services/service-window.helpers";
import { validateWorkflowNodesForActivation } from "../features/automation/services/workflow.helpers";

const TEST_AES_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

test("Authentication: scrypt password hashing verifies valid passwords and rejects mismatches", () => {
  const hash = hashPassword("StrongPass!2026");
  assert.ok(hash.startsWith("scrypt:"));
  assert.equal(verifyPassword("StrongPass!2026", hash), true);
  assert.equal(verifyPassword("WrongPass!2026", hash), false);
  assert.equal(verifyPassword("StrongPass!2026", "invalid-format"), false);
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

test("RBAC & Permissions: enforces permission checks, blocks Super Admin, prevents Admin self-lockout", () => {
  assert.equal(
    hasPermission(["contacts.view", "contacts.create"], "contacts.create"),
    true
  );
  assert.equal(
    hasPermission(["contacts.view"], "contacts.delete"),
    false
  );

  assert.equal(isDisallowedRoleName("Super Admin"), true);
  assert.equal(isDisallowedRoleName("super   admin"), true);
  assert.equal(isDisallowedRoleName("Support Lead"), false);

  assert.equal(
    preventsSelfAdminLockout("Admin", [
      "team.view",
      "team.roles.manage",
      "dashboard.overview.view",
    ]),
    true
  );
  assert.equal(
    preventsSelfAdminLockout("Admin", ["dashboard.overview.view"]),
    false
  );
  assert.equal(preventsSelfAdminLockout("Agent", ["inbox.view"]), true);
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
      normalizedPhoneNumber: "+14155550101", // Duplicate phone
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
      optInStatus: "pending" as const, // Imported without explicit consent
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
