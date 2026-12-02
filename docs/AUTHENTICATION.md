# ConnectFlow Authentication, Organizations & RBAC

This document covers environment configuration, database initialization, and security architecture for **Phase 2 (Authentication, Organizations & RBAC)**.

## 1. Environment Variables

Create a `.env` file from `.env.example` and configure the following variables before running ConnectFlow:

```env
# Required — PostgreSQL connection string (Prisma)
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/connectflow?schema=public"

# Required — HMAC-SHA256 cookie signing secret (minimum 16 chars; 32+ random bytes recommended)
# Generate with: openssl rand -hex 32
AUTH_SECRET="replace-with-random-64-char-hex-secret"

# Required — AES-256-GCM key for encrypting secrets (32 bytes base64 or 64 hex chars)
# Generate with: openssl rand -hex 32
ENCRYPTION_KEY="replace-with-random-64-char-hex-key"

# Base URL used for invitation links, password reset links, and origin checks
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# Optional — Webhook endpoints to dispatch transactional emails via your mail provider
PASSWORD_RESET_WEBHOOK_URL=""
INVITATION_WEBHOOK_URL=""
```

In development (`NODE_ENV !== "production"`), when webhook URLs are unset, password reset URLs (`/reset-password?token=...`) and team invitation URLs (`/invite/<token>`) are printed to the server console log and never exposed in unauthenticated client responses.

## 2. Database Setup & Seeding

```bash
# 1. Push/apply Prisma schema to PostgreSQL
npx prisma migrate deploy   # or `npx prisma db push` for local setup

# 2. Generate Prisma Client
npm run db:generate

# 3. Seed permissions catalog, system roles (ADMIN, MANAGER, AGENT, ANALYST), and dev workspace
npm run db:seed
```

Seeded development credentials (for local testing only):
- Email: `aarav@connectflow.io`
- Default Password: value of `SEED_DEV_PASSWORD` or `ConnectFlow!2026`

## 3. Authentication Architecture

- **Password Hashing**: Uses `bcryptjs` with cost factor `12` (`hashPassword` / `verifyPassword` in `lib/auth/encryption.ts`), plus read-only backward compatibility for legacy `scrypt:` hashes. Plaintext passwords are never stored and `passwordHash` is never returned to client components.
- **Session Storage & Expiration**:
  - Sessions are persisted in PostgreSQL (`UserSession`) with a SHA-256 hash (`tokenHash`) of a cryptographic random token (`sess_...`), IP address, truncated user-agent, `lastActiveAt`, `expiresAt`, and `revokedAt`.
  - Browser cookies (`cf_session` and `cf_org_id`) are `HttpOnly`, `SameSite=Lax`, `Secure` in production, and HMAC-SHA256 signed with `AUTH_SECRET`.
  - Session lifetime & idle timeout respect `SecuritySettings.sessionTimeout` per organization (clamped to `[15 min, 30 days]`).
- **Route Protection (`proxy.ts`)**:
  - Next.js 16 `proxy.ts` protects `/dashboard/:path*` and `/api/overview/:path*`, verifying the signed `cf_session` cookie before hitting routes.
  - Server layouts (`app/(dashboard)/layout.tsx`) and `requireAuth()` verify full database session validity, expiration, revocation, user `ACTIVE` status, and active organization membership on every request.
  - Public routes: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/invite/[token]`, `/api/health`, `/api/webhooks/whatsapp`.
- **Forgot & Reset Password**:
  - Tokens (`rst_...`) are hashed (`sha256Hex`) and stored in `VerificationToken` (`identifier = "pwreset:<userId>"`) with a **30-minute expiration** and prior token invalidation.
  - Resetting a password consumes the token, updates `passwordHash` + `passwordUpdatedAt`, revokes **all active `UserSession` records** for that user, and logs audit/security events.
- **CSRF & Rate Limiting**:
  - `assertSameOriginForMutation()` checks `Origin` against `Host` / `NEXT_PUBLIC_APP_URL` on auth and protected Server Actions.
  - Sliding-window rate limiting protects login (IP + email), registration, forgot/reset password, org creation, and member invitations.

## 4. Organization Multi-Tenancy & Invitations

- Every tenant query and Server Action resolves `ctx.organizationId` strictly from the authenticated `UserSession` + verified `ACTIVE` `OrganizationMember` (never trusting client-supplied `organizationId`).
- Users belonging to multiple organizations can switch via `switchOrganizationAction` (which verifies active membership before updating `cf_org_id`) or create a new isolated organization via `createOrganizationAction`.
- **Invitations (`features/organizations/`)**:
  - Invites store SHA-256 hashed single-use tokens (`inv_...`) expiring after **7 days**.
  - Duplicate active/pending invites to the same email are rejected cleanly.
  - Accepting an invitation (`/invite/[token]`) supports existing ConnectFlow accounts (password verification or matching signed-in session) and new user onboarding inside an atomic Prisma transaction.
  - Only organization `ADMIN`s can remove members or invite/assign the `ADMIN` role, and removing or demoting the last active `ADMIN` is rejected.

## 5. RBAC Roles (`ADMIN`, `MANAGER`, `AGENT`, `ANALYST`)

Every organization automatically provisions 4 system roles via `provisionDefaultOrganizationRoles`:
- **`ADMIN`**: Full organization-level permissions (including settings, team, roles, billing, security, channels, developer APIs).
- **`MANAGER`**: Operational & team management (campaigns, templates, automation, inbox, reports, invites) without role-policy edits, billing/API key governance, or member suspension.
- **`AGENT`**: Inbox conversations, replies, assignments, customer notes, permitted contact updates, and read-only templates/groups/schedules.
- **`ANALYST`**: Read-only analytics, campaign/message/team performance reports, CSV export, and audit log viewing.

`SUPER_ADMIN` role creation (`Super Admin`, `SUPER_ADMIN`, `superadmin`) is explicitly blocked on both client and server (`isDisallowedRoleName`), and critical Admin permissions (`team.view`, `team.roles.manage`, `dashboard.overview.view`) cannot be stripped from the `ADMIN` role (`preventsSelfAdminLockout`).

