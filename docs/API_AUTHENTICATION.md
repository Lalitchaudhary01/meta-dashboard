# ConnectFlow REST API Authentication & Security

## 1. Key Format & Storage

ConnectFlow API keys use an identifiable prefix format:

```
cf_live_<random_url_safe_token>
```

- Keys are generated with cryptographically secure random bytes (`crypto.randomBytes`).
- The full plaintext key is shown **once immediately after creation or rotation**.
- ConnectFlow stores **only a SHA-256 hex digest (`hashedKey`)** and a masked prefix (`cf_live_xxxxxx••••xxxx`) in PostgreSQL (`ApiKey`). Plaintext keys are never written to database tables or audit logs.

## 2. Authenticating Requests

Pass the key in the HTTP `Authorization` header using the `Bearer` scheme:

```http
Authorization: Bearer cf_live_example_token_replace_me
Content-Type: application/json
```

Requests without a valid token receive `HTTP 401 UNAUTHORIZED` with a traceable `requestId`.

## 3. Lifecycle Controls

- **Expiration**: Keys support `30_days`, `90_days`, `1_year`, or `never` expiry options. Expired keys are rejected with `401 API_KEY_EXPIRED`.
- **Revocation**: Revoking a key sets `revokedAt` immediately and rejects requests with `401 API_KEY_REVOKED`.
- **Rotation**: Rotating an active key atomically revokes the old key, creates a replacement linked via `rotatedFromId` preserving scopes, and returns the new token once.
- **Organization Isolation**: Tenant identity is derived exclusively from the verified key record (`ApiKey.organizationId`). Client-supplied org identifiers are ignored.

## 4. Scopes & RBAC

| Scope | Grants Access To |
| :--- | :--- |
| `contacts.read` | `GET /api/v1/contacts`, `GET /api/v1/contacts/{id}`, `GET /api/v1/groups`, `GET /api/v1/groups/{id}` |
| `contacts.write` | `POST /api/v1/contacts`, `PATCH /api/v1/contacts/{id}`, `DELETE /api/v1/contacts/{id}` |
| `templates.read` | `GET /api/v1/templates`, `GET /api/v1/templates/{id}` (Meta `APPROVED` templates only) |
| `conversations.read` | `GET /api/v1/conversations`, `GET /api/v1/conversations/{id}` |
| `messages.send` | `POST /api/v1/messages` |
| `campaigns.read` | `GET /api/v1/campaigns`, `GET /api/v1/campaigns/{id}` |
| `reports.read` | Reserved for read-only reporting API extensions |
| `webhooks.manage` | Webhook integration management scope |

Requests missing the route's required scope fail with `403 INSUFFICIENT_SCOPE`.

## 5. Rate Limits & Monthly Plan Quotas

- **Per-Key Limit**: 120 requests / minute (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After` on `429`).
- **Per-Organization Burst Limit**: 600 requests / minute.
- **Distributed Backend**: Uses Redis (`REDIS_URL`) when configured, falling back to bounded memory windows locally.
- **Subscription Quota**: Plan entitlement (`Plan.apiAccess`, `Plan.monthlyApiLimit`) is enforced before request execution and metered via `API_REQUESTS`.

## 6. Environment Variables

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | Yes | PostgreSQL persistence for keys, logs, webhooks, and CRM records |
| `AUTH_SECRET` | Yes | Session cookie HMAC signing |
| `ENCRYPTION_KEY` | Yes | AES-256-GCM encryption for webhook signing secrets (`whsec_...`) and Meta tokens |
| `REDIS_URL` | Recommended | Distributed rate limiting & BullMQ async outbound webhook worker delivery |
| `NEXT_PUBLIC_APP_URL` | Yes | Public origin for OpenAPI server URLs and redirect guards |
