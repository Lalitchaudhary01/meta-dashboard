# ConnectFlow Production Deployment & Operations Runbook

## 1. Deployment Topology
ConnectFlow runs cleanly as a two-process modular monolith:

1. **Web & API Service (Vercel / Next.js App Router)**
   - Serves Next.js SSR/Streaming pages, dashboard Server Actions, `/api/v1/*`, `/api/webhooks/whatsapp`, `/api/webhooks/billing`, `/api/overview`, and `/api/health`.
   - Serverless functions MUST connect to PostgreSQL through pooled connections (PgBouncer / Prisma Data Platform pooler) and enqueue asynchronous jobs rather than running long-lived loops inside HTTP handlers.
2. **Persistent Worker Service (`Dockerfile.worker` on Railway / Render / Fly.io / ECS / VPS)**
   - Runs `npm run worker` (`scripts/worker.ts`) continuously.
   - Executes all 9 BullMQ workers (`connectflow-outbound-messages`, `connectflow-outbound-webhooks`, `connectflow-campaign-processing`, `connectflow-campaign-messages`, `connectflow-scheduled-messages`, `connectflow-webhook-processing`, `connectflow-message-status-updates`, `connectflow-contact-imports`, `connectflow-workflow-execution`, `connectflow-workflow-steps`) plus the 30-second pending schedule/webhook sweeper.

---

## 2. Production Environment Checklist
Configure all secrets separately per environment (**never reuse dev/staging secrets in production and never expose them via `NEXT_PUBLIC_*`**):

| Variable | Required | Notes |
| :--- | :--- | :--- |
| `DATABASE_URL` | Yes | PostgreSQL URI with `?sslmode=require` (add `?pgbouncer=true&connection_limit=5` for serverless web deployments) |
| `AUTH_SECRET` | Yes | Random >= 32-char secret (`openssl rand -hex 32`) |
| `ENCRYPTION_KEY` | Yes | 64-char hex or 32-byte base64 key (`openssl rand -hex 32`) for AES-256-GCM secrets |
| `NEXT_PUBLIC_APP_URL` | Yes | Canonical `https://` origin (no trailing slash, never localhost) |
| `TRUST_PROXY` | Yes | Set `true` behind Vercel / Nginx / Cloudflare TLS proxy |
| `REDIS_URL` | Yes (Workers) | Managed Redis (`rediss://...` with TLS enabled) |
| `HEALTH_CHECK_TOKEN` | Recommended | Bearer secret for authenticated queue/failure diagnostics at `/api/health` |
| `WHATSAPP_API_BASE_URL` | Optional/Live | `https://graph.facebook.com` |
| `WHATSAPP_API_VERSION` | Live WA | e.g. `v21.0` |
| `WHATSAPP_ACCESS_TOKEN` | Live WA | Meta System User permanent access token |
| `WHATSAPP_APP_SECRET` | Live WA | Meta App Secret (`X-Hub-Signature-256` webhook verification) |
| `WHATSAPP_VERIFY_TOKEN` | Live WA | Webhook challenge verification string |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Live WA | Default Meta WABA ID |
| `WHATSAPP_PHONE_NUMBER_ID` | Live WA | Default Meta Phone Number ID |
| `PAYMENT_PROVIDER` | Live Billing | `stripe` or `razorpay` |
| `PAYMENT_API_KEY` | Live Razorpay | Provider public key ID |
| `PAYMENT_API_SECRET` | Live Billing | Provider secret API key (use test/sandbox keys first) |
| `PAYMENT_WEBHOOK_SECRET` | Live Billing | Webhook HMAC signing secret |

Run local/staging validation anytime without exposing secrets:
```bash
npm run env:check -- --strict-prod --live
```

---

## 3. Exact Production Deployment Steps

### Step A: Apply Safe Additive Prisma Migrations
Review pending migrations first (`npx prisma migrate status`), then run against production PostgreSQL (**never run `migrate reset`**):
```bash
npx prisma migrate deploy
npx prisma generate
```

### Step B: Deploy Next.js App to Vercel
1. Connect Git repository (`vercel.json` is preconfigured).
2. Add all production environment variables in Vercel Project Settings -> Environment Variables.
3. Attach your custom domain and verify HTTPS TLS certificate issuance.
4. Trigger deployment (`vercel --prod`).

### Step C: Deploy Persistent Background Worker (`Dockerfile.worker`)
1. Build and run container with identical `DATABASE_URL`, `REDIS_URL`, `ENCRYPTION_KEY`, `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL`, and `WHATSAPP_*` variables:
   ```bash
   docker build -f Dockerfile.worker -t connectflow-worker:latest .
   docker run -d --name connectflow-worker --restart unless-stopped --env-file .env.production connectflow-worker:latest
   ```
2. Graceful shutdown: send `SIGTERM` (`docker stop`), allowing active BullMQ jobs and DB connections to close cleanly before exit.

### Step D: Register External Provider Webhooks
1. **Meta WhatsApp Cloud API** -> Callback URL: `https://<your-domain>/api/webhooks/whatsapp`, Verify Token: `<WHATSAPP_VERIFY_TOKEN>`. Subscribe to `messages` and `message_template_status_update`. Confirm green verified status in Meta App Dashboard before live messaging.
2. **Stripe / Razorpay** -> Webhook URL: `https://<your-domain>/api/webhooks/billing`. Copy the signing secret into `PAYMENT_WEBHOOK_SECRET`. Test first using sandbox checkout & test webhook replay before switching to live billing keys.

---

## 4. Database Backup & Recovery Procedure
1. **Automated Backups**: Enable daily snapshots + continuous Point-in-Time Recovery (PITR) on managed PostgreSQL (minimum 7–30 day retention).
2. **Manual Encrypted Logical Backup**:
   ```bash
   pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl --file="connectflow_$(date -u +%Y%m%dT%H%M%SZ).dump"
   ```
3. **Pre-Restore Verification**: Always restore into a staging database first to verify row counts (`Organization`, `User`, `Contact`, `Message`, `Subscription`) before cutover:
   ```bash
   pg_restore --dbname="$STAGING_DATABASE_URL" --clean --if-exists --no-owner connectflow_backup.dump
   ```

---

## 5. Dependency Audit Remediation Note
- Production runtime packages audited with `npm audit --omit=dev --omit=optional --json` report **0 vulnerabilities**.
- The 4 high transitive advisories reported under `npm audit` belong solely to build/CLI tool `prisma@6.19.3` (`@prisma/config` -> `deepmerge-ts` `GHSA-ggr8-5vv4-36mx`, `effect` `GHSA-7589-6fvf-x4pw`), listed as `devDependencies` + optional peer of `@prisma/client`. Using `npm ci --omit=dev --omit=optional` in production containers ensures these CLI modules are excluded from production runtime artifacts while keeping Prisma `6.19.3` unbroken.
