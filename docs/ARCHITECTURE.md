# ConnectFlow Architecture

ConnectFlow is organized as a **Feature-Based Modular Monolith (Vertical Slice Architecture)** built on Next.js App Router, TypeScript strict mode, Tailwind CSS, shadcn/ui, Prisma ORM, and PostgreSQL.

## 1. Folder Structure

```text
app/                      # Next.js App Router routing shell, layouts, and API route handlers
  (auth)/                 # Authentication routes (login, register)
  (dashboard)/            # Authenticated dashboard layout and route pages (thin wrappers)
  api/                    # HTTP endpoints (health, overview, WhatsApp webhooks)
features/                 # Business vertical slices (23 self-contained domain modules)
server/                   # Shared server-only infrastructure (integrations, queues, cross-cutting services)
  integrations/           # Meta WhatsApp Cloud API integration & phone normalization
  middleware/             # Rate limiting and request guards
  queue/                  # BullMQ queue config and background job processors
  services/               # Shared server services (audit logging, bootstrap, workspace queries)
components/               # Reusable UI primitives and shared presentation components
  layout/                 # Application shell (sidebar, header, navigation, user menu)
  shared/                 # Multi-feature reusable UI components (DataTable, StatsCard, SettingsLayout, etc.)
  ui/                     # shadcn/ui design system primitives
lib/                      # Framework-agnostic utilities, auth, RBAC, Prisma client, and CRM store
  auth/                   # Session auth & AES-256-GCM / scrypt cryptography helpers
  constants/              # Application-wide constants
  permissions/            # RBAC catalog and permission checks
  utils/                  # Pure shared helpers (cn, csv-download, analytics-range, template-render)
  crm-store.ts            # Client state store hydrated from workspace bootstrap
  prisma.ts               # Singleton Prisma client
config/                   # Navigation & site configuration
hooks/                    # Shared UI hooks (debounce, mobile breakpoint, hydration, theme)
providers/                # React context providers (QueryProvider, ToastProvider)
types/                    # Shared domain TypeScript interfaces and module types
prisma/                   # Prisma schema, migrations, and seed script
scripts/                  # Standalone worker process (`worker.ts`)
tests/                    # Backend unit tests
```

### Feature Modules (`features/`)

- `features/activity-logs`
- `features/analytics`
- `features/api-webhooks`
- `features/auth`
- `features/automation`
- `features/billing`
- `features/campaign-reports`
- `features/campaigns`
- `features/contact-groups`
- `features/contacts`
- `features/general-settings`
- `features/inbox`
- `features/integrations`
- `features/message-reports`
- `features/notifications`
- `features/overview`
- `features/roles-permissions`
- `features/scheduled-messages`
- `features/security`
- `features/team-members`
- `features/team-performance`
- `features/templates`
- `features/whatsapp-accounts`

## 2. Anatomy of a Feature

Each vertical slice in `features/<feature>/` keeps its own UI, mutations, validation, hooks, and domain logic cohesive:

```text
features/<feature>/
  actions/                # Next.js Server Actions (`"use server"`)
  components/             # Feature-specific React client components & workspaces
  hooks/                  # Feature-specific client hooks (when needed)
  schemas/                # Zod schemas & inferred form/payload types (`*.schema.ts`)
  services/               # Pure helpers, client formatters (`*.client.service.ts`), server queries/mutations (`*.server.service.ts`)
  index.ts                # Public feature API barrel
```

App Router pages (`app/(dashboard)/dashboard/.../page.tsx` and `app/(auth)/.../page.tsx`) remain **thin routing shells** that import and render the corresponding workspace component from `@/features/<feature>`.

## 3. Client / Server Boundary Rules

- **`*.server.service.ts` files are server-only.** They import `@/lib/prisma` and execute database queries or background jobs.
- **Never export `*.server.service.ts` from `features/<feature>/index.ts`.** Client Components (`"use client"`) import from `@/features/<feature>` barrels; keeping server services out of `index.ts` prevents bundlers from pulling Prisma/Node dependencies into client bundles.
- `"use server"` action files (`features/<feature>/actions/*.action.ts`) import their sibling `../services/*.server.service` modules directly.
- Shared server modules outside a single feature (such as `app/api/` routes, `server/`, `lib/crm-store.ts`, or another server module) should import the specific `*.action.ts` or `*.server.service.ts` file directly rather than pulling a feature UI barrel.

## 4. Cross-Feature Communication Rules

1. **Features talk through public barrels (`index.ts`)**: When Feature A needs client helpers, Zod schemas, or shared components exported by Feature B, import from `@/features/<feature-b>` rather than reaching into Feature B's internal `components/` folder.
2. **Promote multi-feature helpers to `lib/utils/`**: Pure utility functions needed by 3+ modules or shared UI components belong in `lib/utils/` (for example: `triggerCsvDownload`, `getAnalyticsRangeLabel`, `renderManagedTemplateBody`), not inside a feature slice.
3. **Promote multi-feature UI to `components/shared/`**: UI shared across modules or used inside `components/shared/` (such as `AnalyticsRangePicker`, `SettingsLayout`, `TemplatePreview`, `DataTable`) lives in `components/shared/`, never inside a single feature.
4. **Cross-feature server orchestration lives in `server/`**: Audit logging (`server/services/audit.service.ts`), workspace bootstrap (`server/services/bootstrap.service.ts`), workspace queries (`server/services/workspace-query.service.ts`), Meta WhatsApp Cloud integration (`server/integrations/meta-whatsapp.service.ts`), and BullMQ workers (`server/queue/`) coordinate across features.

## 5. Server Action Conventions

Every Server Action (`features/<feature>/actions/*.action.ts`) follows this standard pipeline:

1. Start the file with `"use server";`.
2. Authenticate and derive workspace/organization scope via `requireSession()` (never trust client-supplied `organizationId`, `workspaceId`, or `userId`).
3. Authorize with `enforcePermission(session, "<permission.key>")`.
4. Validate all inputs with the feature's Zod schema (`features/<feature>/schemas/*.schema.ts`).
5. Delegate domain persistence and transactional work to `*.server.service.ts` or Prisma directly within a clean domain transaction.
6. Record audit/security events via `@/server/services/audit.service` and enqueue asynchronous work via `@/server/queue` when applicable.
7. Return structured serializable result objects (`{ ok: true, ... } | { ok: false, error: string }`).

## 6. Component Placement Rules

- `components/ui/`: Design-system primitives (`Button`, `Card`, `Dialog`, `Input`, `Badge`, etc.). No business logic.
- `components/layout/`: Shell chrome (`AppShell`, `AppSidebar`, `AppHeader`, `UserMenu`, etc.).
- `components/shared/`: Generic CRM building blocks reused across features (`DataTable`, `StatsCard`, `StatusBadge`, `SideDrawer`, `FormModal`, `SettingsLayout`, `AnalyticsRangePicker`, `TemplatePreview`). Must not import from `features/*`.
- `features/<feature>/components/`: Domain components owned by a single feature (workspaces, forms, modals, drawers, detail views).

## 7. Naming Conventions

| Artifact | Convention | Example |
| :--- | :--- | :--- |
| Feature directories | `kebab-case` | `features/contact-groups/` |
| Component files | `kebab-case.tsx` (named PascalCase export) | `contact-form-modal.tsx` -> `ContactFormModal` |
| Server Actions | `*.action.ts` (`*Action` exports) | `contact.action.ts` -> `createContactAction` |
| Validation schemas | `*.schema.ts` | `contact.schema.ts` -> `contactFormSchema` |
| Client/pure services | `*.client.service.ts` or `*.helpers.ts` | `contact.client.service.ts`, `consent.helpers.ts` |
| Server domain services | `*.server.service.ts` | `contact.server.service.ts` |
| Feature hooks | `use-*.ts` | `use-dashboard-data.ts` |
| Public barrels | `index.ts` | `features/contacts/index.ts` |

