-- Additive Phase 11 migration for API Key usage tracking, Webhook health metrics, and Delivery dead-letter tracing.

ALTER TABLE "ApiKey"
  ADD COLUMN IF NOT EXISTS "rotatedFromId" UUID,
  ADD COLUMN IF NOT EXISTS "usageCount" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Webhook"
  ADD COLUMN IF NOT EXISTS "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lastSuccessAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastFailureAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastStatusCode" INTEGER,
  ADD COLUMN IF NOT EXISTS "autoDisabledAt" TIMESTAMP(3);

ALTER TABLE "WebhookDelivery"
  ADD COLUMN IF NOT EXISTS "deliveryId" TEXT,
  ADD COLUMN IF NOT EXISTS "responseSnippet" TEXT,
  ADD COLUMN IF NOT EXISTS "isDeadLetter" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "WebhookDelivery_status_nextRetryAt_idx"
  ON "WebhookDelivery"("status", "nextRetryAt");

ALTER TABLE "ApiRequestLog"
  ADD COLUMN IF NOT EXISTS "apiKeyId" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'ApiRequestLog_apiKeyId_fkey'
  ) THEN
    ALTER TABLE "ApiRequestLog"
      ADD CONSTRAINT "ApiRequestLog_apiKeyId_fkey"
      FOREIGN KEY ("apiKeyId") REFERENCES "ApiKey"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "ApiRequestLog_apiKeyId_createdAt_idx"
  ON "ApiRequestLog"("apiKeyId", "createdAt");

CREATE INDEX IF NOT EXISTS "ApiRequestLog_requestId_idx"
  ON "ApiRequestLog"("requestId");
