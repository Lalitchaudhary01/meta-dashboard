# ConnectFlow Public REST API (`/api/v1`) Documentation

- **Base URL**: `https://<your-domain>/api/v1`
- **OpenAPI 3.1 Spec**: `GET /api/v1/openapi.json`
- **Max Request Payload**: `256 KB` (`413 PAYLOAD_TOO_LARGE` above limit)
- **Tracing Header**: Every response returns `X-Request-Id: req_...` and echoes `requestId` in JSON bodies.

## Response & Error Envelope

### Success
```json
{
  "data": { "...": "..." },
  "meta": { "page": 1, "pageSize": 20, "total": 42, "totalPages": 3 },
  "requestId": "req_1234567890abcdef"
}
```

### Error
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid contact payload.",
    "details": { "phone": ["Enter a valid 7-15 digit phone number"] }
  },
  "requestId": "req_1234567890abcdef"
}
```

| Status | Meaning |
| :--- | :--- |
| `400` | Malformed JSON, invalid UUID, or query parameter error |
| `401` | Missing, invalid, expired, or revoked Bearer API key |
| `403` | Insufficient scope or subscription plan lacks API access |
| `404` | Resource not found in the API key's organization |
| `409` | Duplicate phone/email or conflicting resource state |
| `413` | Request body exceeded 256 KB limit |
| `422` | Business validation failed (e.g. expired 24h WhatsApp window, unapproved template) |
| `429` | Per-key / per-org rate limit or monthly API request quota exceeded |

---

## Endpoints

### Contacts

#### `GET /api/v1/contacts` (`contacts.read`)
Query parameters:
- `page` (default `1`), `pageSize` (`1..100`, default `8`)
- `search`, `groupId`, `tag`
- `optInStatus`: `all | opted_in | pending | opted_out`
- `leadStatus`: `all | new | qualified | negotiation | customer | inactive`
- `sortBy`: `createdAt | name | lastInteractionAt | optInStatus | leadStatus`
- `sortDir`: `asc | desc`

#### `GET /api/v1/contacts/{id}` (`contacts.read`)
Returns a single organization-scoped contact.

#### `POST /api/v1/contacts` (`contacts.write`)
```bash
curl -X POST "https://your-domain.com/api/v1/contacts" \
  -H "Authorization: Bearer cf_live_..." \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Priya Sharma",
    "countryCode": "+91",
    "phone": "9820011223",
    "email": "priya@example.com",
    "optInStatus": "opted_in",
    "optInSource": "API Sync"
  }'
```

#### `PATCH /api/v1/contacts/{id}` (`contacts.write`)
Partial update validated by `updateContactInputSchema`.

#### `DELETE /api/v1/contacts/{id}` (`contacts.write`)
Soft-deletes a contact and emits `contact.deleted` webhook asynchronously.

---

### Contact Groups (`contacts.read`)
- `GET /api/v1/groups` (`page`, `pageSize`, `search`, `type`: `all | static | dynamic`)
- `GET /api/v1/groups/{id}`

---

### Message Templates (`templates.read`)
- `GET /api/v1/templates` (`search`, `category`, `language`, `page`, `pageSize` — returns `APPROVED` Meta templates only)
- `GET /api/v1/templates/{id}` (returns `404` if template is not `APPROVED`)

---

### Conversations (`conversations.read`)
- `GET /api/v1/conversations` (`status`: `ALL | OPEN | CLOSED | ARCHIVED`, `assignment`, `search`, `whatsappAccountId`, `limit`, `cursor`)
- `GET /api/v1/conversations/{id}`

---

### WhatsApp Messages (`messages.send`)

#### `POST /api/v1/messages`
Routes through `message.server.service.ts`, preserving:
- 24-hour WhatsApp customer service window checks for `TEXT` and media messages
- Meta `APPROVED` check for `TEMPLATE` messages
- Monthly `OUTBOUND_MESSAGES` quota & usage tracking
- SSRF/MIME validation for `IMAGE | VIDEO | AUDIO | DOCUMENT`

Example (`TEMPLATE`):
```json
{
  "contactId": "550e8400-e29b-41d4-a716-446655440000",
  "type": "TEMPLATE",
  "templateId": "550e8400-e29b-41d4-a716-446655440001",
  "bodyParameters": ["Priya", "ORD-88241"]
}
```

---

### Campaigns (`campaigns.read`)
- `GET /api/v1/campaigns` (`search`, `status`, `category`, `sortBy`, `sortDir`, `page`, `pageSize`)
- `GET /api/v1/campaigns/{id}`
