# ConnectFlow — WhatsApp Cloud API Integration Guide

This document describes the production environment-based Meta WhatsApp Cloud API integration implemented in ConnectFlow. No mock delivery providers or simulated Meta responses are used in production paths: every outbound send, webhook signature validation, account check, and delivery status update is backed by real Graph API HTTP calls, HMAC-SHA256 verification, and PostgreSQL state transitions.

---

## 1. Environment Variables

Configure the following environment variables in `.env` (see `.env.example` for the full template). Never expose secrets via `NEXT_PUBLIC_*` variables.

| Variable | Required | Example | Purpose |
| :--- | :---: | :--- | :--- |
| `WHATSAPP_API_BASE_URL` | Optional | `https://graph.facebook.com` | Base URL for Meta Graph API calls. Defaults to `https://graph.facebook.com`. |
| `WHATSAPP_API_VERSION` | Yes (for API calls) | `v21.0` | Graph API version (`v19.0`, `v20.0`, `v21.0`, etc.). Missing/invalid returns `NOT_CONFIGURED`. |
| `WHATSAPP_ACCESS_TOKEN` | Yes (or per-account encrypted token) | `EAAB...` | Permanent Meta System User Access Token with `whatsapp_business_messaging` and `whatsapp_business_management`. Stored encrypted if entered per account. |
| `WHATSAPP_APP_SECRET` | Yes (for webhooks) | `a1b2c3d4...` | Meta App Secret used to validate `X-Hub-Signature-256` HMAC signatures on incoming webhooks. Missing returns HTTP `503`. |
| `WHATSAPP_VERIFY_TOKEN` | Yes (for webhook handshake) | `connectflow_verify_2026` | Shared verify token checked during Meta's `GET /api/webhooks/whatsapp` subscription challenge. |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Optional fallback | `102938475610293` | Default WABA ID fallback if an account record omits it or when resolving env-based setups. |
| `WHATSAPP_PHONE_NUMBER_ID` | Optional fallback | `203948576123456` | Default Phone Number ID fallback used for sending and inbound webhook fallback resolution. |
| `WHATSAPP_WEBHOOK_CALLBACK_URL` | Optional | `https://api.yourdomain.com/api/webhooks/whatsapp` | Displayed in setup diagnostics / documentation. |
| `WHATSAPP_DEFAULT_COUNTRY_CODE` | Optional | `91` | Default dialing country code for normalizing local numbers without `+`. |
| `REDIS_URL` | Recommended | `redis://localhost:6379` | Redis connection string for BullMQ background workers (`outbound`, `inbound`, `status updates`). Without `REDIS_URL`, outbound messages dispatch synchronously in-process and report status directly. |

### Behavior When Credentials Are Missing

- Application startup, dashboard rendering, authentication, contacts, and CRM modules **never crash** when Meta variables are empty.
- Health status reports explicit `NOT_CONFIGURED` diagnostics (`getWhatsAppEnvStatus()`, exposed safely at `GET /api/health` without secrets).
- Attempting to send or validate a WhatsApp account returns an explicit `NOT_CONFIGURED` / actionable error listing missing variables (`WHATSAPP_API_VERSION`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`).
- Messages are **never** falsely marked `SENT` or `DELIVERED` when Meta API is unconfigured.

---

## 2. Meta Developer App & WABA Setup

1. Create or open your **Meta for Developers** app (`Business` type) at `developers.facebook.com`.
2. Add the **WhatsApp** product to the app.
3. In **Meta Business Manager -> Business Settings -> System Users**:
   - Create an Admin System User (e.g., `ConnectFlow Cloud API`).
   - Assign your **WhatsApp Business Account (WABA)** and App to this System User.
   - Generate a permanent access token with permissions:
     - `whatsapp_business_messaging`
     - `whatsapp_business_management`
   - Store this token in `WHATSAPP_ACCESS_TOKEN` (or enter per-account inside **Channels -> WhatsApp Business Accounts** where it is encrypted at rest via AES-256-GCM using `ENCRYPTION_SECRET`).
4. Locate **App Secret** under **App Settings -> Basic** and set `WHATSAPP_APP_SECRET`.
5. Choose a strong random string for `WHATSAPP_VERIFY_TOKEN`.
6. Copy your **WABA ID** (`WHATSAPP_BUSINESS_ACCOUNT_ID`) and **Phone Number ID** (`WHATSAPP_PHONE_NUMBER_ID`) from **WhatsApp -> API Setup**.

---

## 3. Webhook Configuration

ConnectFlow exposes the Meta Cloud API webhook endpoint at:

```text
https://<your-domain>/api/webhooks/whatsapp
```

1. **Verification (`GET /api/webhooks/whatsapp`)**:
   - Meta sends `hub.mode=subscribe`, `hub.verify_token`, and `hub.challenge`.
   - Verified using constant-time comparison (`timingSafeEqual`) against `WHATSAPP_VERIFY_TOKEN`.
   - Returns HTTP `200` with plain-text `hub.challenge` when valid, or `403` on mismatch.
2. **Event Delivery (`POST /api/webhooks/whatsapp`)**:
   - Reads the **raw request body bytes** before parsing JSON.
   - Validates `X-Hub-Signature-256` (`sha256=<hex>`) via HMAC-SHA256 against `WHATSAPP_APP_SECRET`.
   - Rejects unconfigured secret with `503` and invalid signature with `401`.
   - Deduplicates every event via `WebhookEvent` unique index (`[organizationId, source, externalEventId]`).
   - Enqueues to BullMQ `QUEUE_NAMES.WEBHOOKS` / `QUEUE_NAMES.MESSAGE_STATUS` when Redis is enabled, or processes idempotently inline when Redis is absent.
3. In Meta Developer Portal -> **WhatsApp -> Configuration -> Webhook**, subscribe to:
   - `messages` (inbound customer text/media/location/interactive messages + `sent`/`delivered`/`read`/`failed` status updates)
   - `message_template_status_update` (optional template status sync)

---

## 4. Background Queue & Workers (Redis + BullMQ)

When `REDIS_URL` is configured:

- Outbound messages (`sendTextMessageAction`, `sendTemplateMessageAction`, `sendMediaMessageAction`, `retryMessageAction`) persist as `QUEUED` and enqueue idempotent BullMQ jobs on `connectflow-outbound-messages`.
- Webhook deliveries enqueue onto `connectflow-webhook-processing` and `connectflow-message-status-updates`.
- Run the worker process alongside your Next.js app:

```bash
npm run worker
```

Workers implement:
- Exponential backoff retries (`5` attempts starting at `2000ms`) for transient network failures, HTTP `429`, and `5xx` errors.
- Immediate permanent failure (`UnrecoverableError`) for non-retryable client/policy errors (expired auth token `190`, invalid template, invalid parameter, 24h window violation `131047`).
- Monotonic message status progression (`QUEUED -> PROCESSING -> SENT -> DELIVERED -> READ`, with `FAILED` only before `DELIVERED`/`READ`).

---

## 5. Architecture Overview

- `server/integrations/whatsapp/`:
  - `meta/meta-whatsapp.config.ts` — runtime env validation (`getWhatsAppEnvStatus`, `resolveGraphRuntimeConfig`)
  - `meta/meta-whatsapp.client.ts` — Meta Graph HTTP client (`AbortController` timeouts, Bearer header, retry policy, safe error classification)
  - `meta/meta-whatsapp.mapper.ts` — outbound payload builders & inbound webhook mappers
  - `meta/meta-whatsapp.errors.ts` — typed `MetaWhatsAppError` & retryability classification
  - `services/whatsapp-api.service.ts` — high-level send, account verify, and HMAC challenge helpers
  - `services/inbound-webhook.service.ts` — contact auto-upserts, 24h service window extension, idempotent status updates
- `features/whatsapp-accounts/` — CRUD + live Graph verification & account status diagnostics
- `features/conversations/` — multi-tenant inbox list, thread detail, assignment, status, read state, labels, internal notes
- `features/whatsapp-messaging/` — text, template, media, location dispatch, retry, and status-audited message history

---

## 6. Local Testing

### A. Automated Tests (Mocked Graph API)

```bash
npm test
```

### B. Simulate Webhook Verification (`GET`)

```bash
curl "http://localhost:3000/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=$WHATSAPP_VERIFY_TOKEN&hub.challenge=test_challenge_123"
```

### C. Simulate Signed Webhook Payload (`POST`)

```bash
PAYLOAD='{"object":"whatsapp_business_account","entry":[{"id":"YOUR_WABA_ID","changes":[{"field":"messages","value":{"metadata":{"phone_number_id":"YOUR_PHONE_NUMBER_ID"},"contacts":[{"wa_id":"919876543210","profile":{"name":"Test Customer"}}],"messages":[{"from":"919876543210","id":"wamid.HBgtest123","timestamp":"1764672000","type":"text","text":{"body":"Hello ConnectFlow!"}}]}}]}]}'
SIG="sha256=$(printf '%s' "$PAYLOAD" | openssl dgst -sha256 -hmac "$WHATSAPP_APP_SECRET" | sed 's/^.* //')"
curl -X POST http://localhost:3000/api/webhooks/whatsapp \
  -H "Content-Type: application/json" \
  -H "X-Hub-Signature-256: $SIG" \
  -d "$PAYLOAD"
```

---

## 7. Production Deployment Checklist

- [ ] Set `NODE_ENV=production`, strong `ENCRYPTION_SECRET` (32+ bytes hex/base64), and `SESSION_SECRET`.
- [ ] Set `WHATSAPP_API_BASE_URL`, `WHATSAPP_API_VERSION`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, and `WHATSAPP_ACCESS_TOKEN` (or connect per-account encrypted System User tokens).
- [ ] Configure managed PostgreSQL and run `npx prisma migrate deploy`.
- [ ] Configure managed Redis (`REDIS_URL`) and run `npm run worker` as a supervised background service.
- [ ] Configure Meta Webhook callback URL over HTTPS and verify `GET /api/webhooks/whatsapp` passes handshake.
- [ ] Verify `GET /api/health` returns `{ status: "ok", whatsappCloudApi: { configured: true }, queue: { redisConfigured: true } }`.
- [ ] Keep WhatsApp templates synced and in `APPROVED` status before dispatching outside the 24-hour customer service window.
