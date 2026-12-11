# ConnectFlow Outbound Webhooks Documentation

## 1. Architecture & Delivery Guarantees

ConnectFlow dispatches outbound webhook events asynchronously through BullMQ (`QUEUE_NAMES.OUTBOUND_WEBHOOKS`), backed by PostgreSQL idempotency tables (`WebhookEvent` + `WebhookDelivery`):

- **Never synchronous inside Server Actions**: Creating a contact, completing a campaign, or triggering a test webhook writes PostgreSQL records and enqueues a background BullMQ job (`attempts: 5`).
- **Signing Secret Confidentiality**: Endpoint signing secrets (`whsec_...`) are shown once on creation or rotation and stored encrypted via AES-256-GCM (`encryptSecret` / `ENCRYPTION_KEY`).
- **SSRF & DNS Rebinding Protection**: Target URLs must use public `https://` without embedded credentials, cannot resolve to loopback (`127.0.0.0/8`, `::1`), RFC1918 (`10/8`, `172.16/12`, `192.168/16`), link-local/cloud metadata (`169.254.169.254`, `metadata.google.internal`), or internal domains, are re-verified via `dns.lookup` before dispatch, and disable HTTP redirects (`redirect: "manual"`).

## 2. Signed Request Headers

Every outbound webhook POST includes:

| Header | Description |
| :--- | :--- |
| `X-ConnectFlow-Event` | Event name (e.g. `message.delivered`) |
| `X-ConnectFlow-Delivery` | Unique delivery UUID (`del_...`) for idempotent deduplication |
| `X-ConnectFlow-Timestamp` | Unix timestamp (seconds) |
| `X-ConnectFlow-Signature-256` | Timestamped HMAC-SHA256 header formatted as `t=<unix>,v1=<hex>` |

## 3. Verifying Signatures in Node.js (with Replay Protection)

```ts
import crypto from "node:crypto";

export function verifyConnectFlowWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  signingSecret: string,
  toleranceSeconds = 300
): boolean {
  if (!signatureHeader || !signingSecret) return false;
  const parts = signatureHeader.split(",").map((s) => s.trim());
  const timestampStr = parts.find((p) => p.startsWith("t="))?.slice(2);
  const signatures = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!timestampStr || signatures.length === 0) return false;

  const timestamp = Number(timestampStr);
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return false; // Reject stale replay
  }

  const expected = crypto
    .createHmac("sha256", signingSecret)
    .update(`${timestampStr}.${rawBody}`, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  return signatures.some((sig) => {
    const sigBuf = Buffer.from(sig, "utf8");
    return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(expectedBuf, sigBuf);
  });
}
```

## 4. Event Catalog

- **Contacts**: `contact.created`, `contact.updated`, `contact.deleted`
- **Messaging**: `message.received`, `message.sent`, `message.delivered`, `message.read`, `message.failed`
- **Conversations**: `conversation.created`, `conversation.updated`
- **Campaigns**: `campaign.started`, `campaign.completed`, `campaign.failed`
- **Templates**: `template.status_updated`
- **Billing**: `subscription.updated`, `payment.succeeded`, `payment.failed`
- **Testing**: `webhook.test` (dispatched strictly by the Test Webhook action)

## 5. Retries, Dead-Letter Handling & Replay

- **Transient Retries**: HTTP `408`, `425`, `429`, `5xx`, and network timeouts retry up to **5 attempts** with exponential backoff + jitter.
- **Non-Retryable**: `3xx` redirects (SSRF policy) and permanent `4xx` responses (`400`, `401`, `403`, `404`, `410`) fail immediately without retry.
- **Dead-Letter & Health**: Permanently failed deliveries are marked `status = FAILED` and `isDeadLetter = true`. After **10 consecutive failures**, the endpoint automatically disables (`autoDisabledAt`). Operators can inspect response snippets and trigger **Replay** from **Dashboard -> API & Webhooks**.
