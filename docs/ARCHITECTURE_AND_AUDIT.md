# ConnectFlow — Codebase Audit & Full-Stack Architecture

## 1. Phase 1 Codebase Audit Summary

This repository uses the Next.js 16 App Router (`cacheComponents: true`, `partialPrefetching: true`, TypeScript `strict: true`, Tailwind CSS v4) with top-level project folders (`app/`, `components/`, `config/`, `lib/`, `schemas/`, `services/`, `types/`).

### Audited Routes & Existing Modules

| Route | Component | Forms / Mutations | Table / Data Filters | Target Domain |
|---|---|---|---|---|
| `/dashboard` | `OverviewDashboard` | Date range selector | KPI stats, messaging activity series, campaign performance, recent campaigns & activity, WhatsApp card | Analytics / Overview |
| `/dashboard/inbox` | `InboxWorkspace` | Message composer, template picker, assignment selector, status toggle, tag assign, contact lead status edit, internal note form | Search, folder filter (`all`, `unread`, `assigned_to_me`, `unassigned`, `closed`), priority, 24h window | Conversations & Messaging |
| `/dashboard/contacts` | `ContactsWorkspace` | Create/Edit contact (`name`, `countryCode`, `phone`, `email`, `company`, `city`, `country`, `tags`, `groupIds`, `optInStatus`, `optInSource`, `notes`), CSV Import modal, inline note | Search, tag filter, group filter, opt-in filter, lead status, sorting, pagination, bulk tag/group/export | Contacts & CRM |
| `/dashboard/groups` & `/dashboard/groups/[id]` | `GroupsWorkspace`, `GroupDetailWorkspace` | Create/Edit group (`name`, `description`, `color`, `type`, `memberIds`, dynamic `segment` JSON conditions), remove member | Search, type (`static`/`dynamic`), pagination | Contact Groups |
| `/dashboard/campaigns` & `/dashboard/campaigns/[id]` | `CampaignsWorkspace`, `CampaignDetailWorkspace` | Campaign wizard (`name`, `description`, `category`, `internalNotes`, audience contacts/groups, `templateId`, `variableMappings`, `scheduleMode`, `scheduledAt`, `timezone`), launch/cancel status | Search, status filter, category filter, sorting, pagination, recipient delivery breakdown | Campaigns |
| `/dashboard/templates` | `TemplatesWorkspace` | Template wizard (`name`, `category`, `language`, `headerType`, `headerText`, `body`, `footer`, `buttons`, `sampleValues`), duplicate, submit for approval, delete | Category tabs (`Marketing`, `Utility`, `Authentication`), search, status filter | Message Templates |
| `/dashboard/automation` | `AutomationWorkspace` | Workflow metadata & node/connection builder (`trigger`, `condition`, `action`, `delay`), status toggle (`Active`/`Paused`/`Draft`) | Search, status filter, execution history log | Automation & Workflows |
| `/dashboard/scheduled` | `ScheduledWorkspace` | Schedule modal (`recipientType`, `contactId`/`groupId`, `messageType`, `templateId`, `customBody`, `scheduledDate`, `scheduledTime`, `timezone`), cancel, duplicate | List & calendar views, search, status filter | Scheduled Messages |
| `/dashboard/analytics` & `/dashboard/reports/*` | `AnalyticsWorkspace`, `CampaignReportsWorkspace`, `MessageReportsWorkspace`, `TeamPerformanceWorkspace` | Date range presets + custom range | Aggregated message volume, category split, campaign funnels, team SLA metrics | Analytics & Reports |
| `/dashboard/team` | `TeamWorkspace` | Invite member (`name`, `email`, `roleId`, `department`, `invitationMessage`), edit member, change role, bulk role update, suspend/reactivate/remove | Search, role/status/department filters, sort, pagination, CSV export | Team & Invitations |
| `/dashboard/roles` | `RolesWorkspace` | Create custom role (no Super Admin), toggle granular permission matrix, save/discard | Permission search, per-category select/clear, self-lock guard | RBAC & Permissions |
| `/dashboard/activity` | `ActivityWorkspace` | Read-only audit log inspection | Search, category, user, module, action, status, security filter, date range, CSV export | Activity & Audit Logs |
| `/dashboard/channels/whatsapp` | `WhatsAppAccountsWorkspace` | 5-step onboarding wizard (`portfolioId`, `wabaId`, `businessName`, `countryCode`, `phoneNumber`, `displayName`, `phoneNumberId`, token), edit, disconnect | Account cards, status check | WhatsApp Cloud API |
| `/dashboard/integrations` | `IntegrationsWorkspace` | Provider connection & config fields (encrypted server-side) | Category tabs, status filter, search | Integrations |
| `/dashboard/developers` | `DevelopersWorkspace` | Create/regenerate/revoke API keys (SHA-256 hashed), create/edit/delete webhooks (encrypted secrets), test delivery trigger | Tabs (`API Keys`, `Webhooks`, `API Logs`, `Docs`), method/status/date log filters | Developer Tools |
| `/dashboard/settings` | `GeneralSettingsWorkspace` | Workspace profile + logo, Business info, Regional prefs, Messaging prefs, Appearance & Workspace prefs | Section tabs, dirty tracking | Workspace Settings |
| `/dashboard/settings/notifications` | `NotificationsWorkspace` | Email/In-App/WhatsApp notification toggles, DND, Quiet Hours, Mark Read / Delete history | Search, category, read/unread filters | Notifications |
| `/dashboard/billing` | `BillingWorkspace` | Billing profile edit, usage alerts threshold & toggles | Usage overview, Recharts trend, category breakdown, usage history filters/CSV export, sample invoices | Billing & Usage |
| `/dashboard/settings/security` | `SecurityWorkspace` | Update email, password strength & change, 5-step 2FA setup/disable, login verification, revoke sessions | Login history date/status/device filters + CSV export, security activity category filter | Security & Sessions |

## 2. Environment Readiness Notes

- **Database**: PostgreSQL CLI (`psql` / `postgres`) and Redis (`redis-server`) are not installed on this local host yet, and `.env` has not been configured.
- **Prisma Migration Artifacts**: `prisma/schema.prisma` and `prisma/migrations/0001_init/migration.sql` are generated and schema-validated; applying `prisma migrate deploy` + `npx tsx prisma/seed.ts` requires a running PostgreSQL instance with `DATABASE_URL` configured in `.env`.
- **Meta WhatsApp Cloud API**: Implemented service contracts (`lib/services/meta-whatsapp.service.ts`) and signed webhook endpoint (`app/api/webhooks/whatsapp/route.ts`) using environment variables (`META_GRAPH_API_VERSION`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, per-account encrypted token). Live message sending requires connecting valid Meta credentials in `.env` and WhatsApp Account setup.
- **Background Queues**: Implemented BullMQ queue producers and worker processors (`lib/queues/`). Requires `REDIS_URL` pointing to a running Redis server to execute background jobs asynchronously.

## 3. Module Backend Checklist

- [x] Phase 1: Codebase Audit
- [x] Phase 2: PostgreSQL Prisma Schema & Migration (`prisma/schema.prisma`, `prisma/migrations/0001_init/migration.sql`)
- [x] Phase 3: Auth, RBAC, Encryption & Core Services (`lib/auth.ts`, `lib/permissions.ts`, `lib/encryption.ts`, `lib/rate-limit.ts`)
- [x] Phase 4: Server Actions (`action/*.action.ts` — all 25 modules) & Services (`lib/services/*.service.ts`)
- [x] Phase 5: Frontend Module Integration (`app/(dashboard)/layout.tsx`, `/login`, `/register`, `WorkspaceSessionProvider`, `lib/crm-store.ts` server sync)
- [x] Phase 6: Meta WhatsApp Cloud API & BullMQ Queues (`lib/services/meta-whatsapp.service.ts`, `app/api/webhooks/whatsapp/route.ts`, `lib/queues/`)
- [x] Phase 7: Automated Unit & Rule Tests + Docs (`tests/backend.test.ts`, `docs/BACKEND_AND_DEPLOYMENT.md`)
