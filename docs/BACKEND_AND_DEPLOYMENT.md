# ConnectFlow — Backend, Database & Deployment Guide

## 1. Environment Variables

Copy `.env.example` to `.env` and configure:

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string used by Prisma (`prisma/schema.prisma`) |
| `AUTH_SECRET` | Yes | HMAC-SHA256 cookie signing secret (min 32 random bytes) |
| `ENCRYPTION_KEY` | Yes | 64-char hex or 32-byte base64 key for AES-256-GCM encryption of Meta access tokens, webhook secrets & integration configs |
| `REDIS_URL` | Optional | Redis connection URL enabling BullMQ background queues for campaigns, scheduled messages, imports, workflows & status updates |
| `META_GRAPH_API_VERSION` | Optional | Meta Graph API version (defaults to `v21.0`) |
| `META_GRAPH_API_BASE_URL` | Optional | Defaults to `https://graph.facebook.com` |
| `META_APP_SECRET` | Optional | Meta App Secret for verifying incoming `X-Hub-Signature-256` webhook payloads |
| `META_WEBHOOK_VERIFY_TOKEN` | Optional | Verification token matched during Meta webhook `GET /api/webhooks/whatsapp` challenge |
| `NEXT_PUBLIC_APP_URL` | Optional | Public URL of the deployed ConnectFlow app |

---

## 2. Database Setup & Migrations

1. Validate schema & generate Prisma Client:
   ```bash
   npx prisma validate
   npm run db:generate
   ```
2. Apply initial schema migration (`prisma/migrations/0001_init/migration.sql`) to PostgreSQL:
   ```bash
   npm run db:migrate
   ```
3. Run the development seed script (creates dev organization, workspace, dev admin `aarav@connectflow.io`, RBAC roles & permissions, dev contacts/groups/templates/draft campaign — never creates fake live Meta credentials):
   ```bash
   npm run db:seed
   ```
4. Sign in at `/login` (or provision a fresh organization via `/register`).

---

## 3. Centralized Server Actions (`action/*.action.ts`)

All Server Actions return `{ success: boolean, data?: T, error?: string, fieldErrors?: Record<string, string[]> }` and enforce:
1. Authenticated session (`getSessionContext` via `httpOnly` signed cookie + `UserSession` table)
2. Server-resolved `organizationId` and `workspaceId` (never trusting client-supplied org IDs)
3. Granular RBAC check (`requireAuth(permissionKey)`)
4. Zod validation with field-level errors
5. Append-only audit logs (`ActivityLog` / `SecurityEvent`)

### Action Modules
- `action/auth.action.ts`: `loginAction`, `registerOrganizationAction`, `logoutAction`
- `action/organization.action.ts`: `switchOrganizationAction`, `updateOrganizationAction`
- `action/workspace.action.ts`: `updateWorkspaceAction`
- `action/team.action.ts`: `inviteMemberAction`, `updateMemberAction`, `bulkUpdateMemberRoleAction`, `removeMemberAction`
- `action/role.action.ts`: `createRoleAction`, `updateRolePermissionsAction`
- `action/permission.action.ts`: `listPermissionsAction`
- `action/contact.action.ts`: `createContactAction`, `updateContactAction`, `deleteContactsAction`, `addContactNoteAction`, `importContactsAction`
- `action/contact-group.action.ts`: `createContactGroupAction`, `addContactsToGroupAction`, `removeContactFromGroupAction`, `deleteContactGroupAction`
- `action/contact-tag.action.ts`: `bulkAssignTagAction`
- `action/inbox.action.ts`: `updateConversationStatusAction`, `assignConversationAction`, `setConversationReadStateAction`, `openOrCreateConversationAction`
- `action/message.action.ts`: `sendMessageAction` (enforces 24h customer service window for freeform messages)
- `action/template.action.ts`: `createTemplateAction`, `submitTemplateForApprovalAction`, `deleteTemplateAction`, `syncTemplatesAction`
- `action/campaign.action.ts`: `createCampaignAction` (enforces explicit opt-in consent & deduplication), `updateCampaignStatusAction`
- `action/scheduled-message.action.ts`: `createScheduledMessageAction`, `cancelScheduledMessageAction`
- `action/workflow.action.ts`: `createWorkflowAction`, `updateWorkflowStatusAction`, `saveWorkflowNodesAction`
- `action/analytics.action.ts`: `getAnalyticsSummaryAction`
- `action/notification.action.ts`: `updateNotificationPreferencesAction`, `markNotificationReadAction`, `markAllNotificationsReadAction`, `deleteNotificationAction`
- `action/activity.action.ts`: `listActivityLogsAction`
- `action/whatsapp-account.action.ts`: `connectWhatsAppAccountAction` (encrypts access token via AES-256-GCM), `updateWhatsAppAccountAction`
- `action/integration.action.ts`: `updateIntegrationAction` (encrypts connector configuration)
- `action/api-key.action.ts`: `createApiKeyAction` (stores SHA-256 hash only; returns raw token once in memory), `revokeApiKeyAction`
- `action/webhook.action.ts`: `upsertWebhookAction` (encrypts signing secret), `deleteWebhookAction`
- `action/billing.action.ts`: `updateBillingProfileAction`, `updateUsageAlertsAction`
- `action/settings.action.ts`: `updateWorkspaceProfileSettingsAction`, `updateBusinessInformationSettingsAction`, `updateRegionalSettingsAction`, `updateMessagingSettingsAction`, `updateWorkspacePrefsAction`
- `action/security.action.ts`: `changePasswordAction`, `updateSecurityEmailAction`, `enableTwoFactorAction`, `disableTwoFactorAction`, `toggleLoginVerificationAction`, `revokeUserSessionAction`, `revokeOtherUserSessionsAction`

---

## 4. API Routes & Background Worker

For the full production deployment topology (`vercel.json`, `Dockerfile.worker`), managed PostgreSQL pooling, PITR backup/recovery, and verification checklists, see [DEPLOYMENT_RUNBOOK.md](./DEPLOYMENT_RUNBOOK.md).

- `GET /api/health`: Reports PostgreSQL, Redis, WhatsApp Cloud API, and Payment readiness (with Bearer `HEALTH_CHECK_TOKEN` diagnostics for queues and failure metrics).
- `GET /api/overview`: Authenticated organization-scoped dashboard metrics endpoint.
- `GET /api/webhooks/whatsapp`: Handles Meta webhook subscription challenge (`META_WEBHOOK_VERIFY_TOKEN`).
- `POST /api/webhooks/whatsapp`: Verifies `X-Hub-Signature-256`, deduplicates events via `WebhookEvent` composite unique index, and enqueues BullMQ status/inbound jobs.
- Worker process (requires `REDIS_URL` + `DATABASE_URL`):
  ```bash
  npm run worker
  ```

