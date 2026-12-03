-- Additive Phase 7 migrations for Scheduled Messages & Automation Workflows

ALTER TYPE "ScheduledMessageStatus" ADD VALUE IF NOT EXISTS 'DRAFT';
ALTER TYPE "ScheduledMessageStatus" ADD VALUE IF NOT EXISTS 'SCHEDULED';
ALTER TYPE "ScheduledMessageStatus" ADD VALUE IF NOT EXISTS 'DELIVERED';
ALTER TYPE "ScheduledMessageStatus" ADD VALUE IF NOT EXISTS 'READ';

ALTER TYPE "WorkflowExecutionStatus" ADD VALUE IF NOT EXISTS 'WAITING';
ALTER TYPE "WorkflowExecutionStatus" ADD VALUE IF NOT EXISTS 'PAUSED';
ALTER TYPE "WorkflowExecutionStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

ALTER TABLE "ScheduledMessage"
  ADD COLUMN IF NOT EXISTS "metaMessageId" TEXT,
  ADD COLUMN IF NOT EXISTS "errorCode" TEXT,
  ADD COLUMN IF NOT EXISTS "attemptCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "sentAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deliveredAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "readAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "failedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "ScheduledMessage_metaMessageId_idx"
  ON "ScheduledMessage"("metaMessageId");

ALTER TABLE "ScheduledMessageRecipient"
  ADD COLUMN IF NOT EXISTS "deliveredAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "readAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "failedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "errorCode" TEXT;

CREATE INDEX IF NOT EXISTS "ScheduledMessageRecipient_metaMessageId_idx"
  ON "ScheduledMessageRecipient"("metaMessageId");

ALTER TABLE "WorkflowExecution"
  ADD COLUMN IF NOT EXISTS "organizationId" UUID,
  ADD COLUMN IF NOT EXISTS "triggerType" TEXT,
  ADD COLUMN IF NOT EXISTS "triggerEventId" TEXT,
  ADD COLUMN IF NOT EXISTS "depth" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "currentStepIndex" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "context" JSONB NOT NULL DEFAULT '{}'::JSONB,
  ADD COLUMN IF NOT EXISTS "isDryRun" BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS "WorkflowExecution_workflowId_triggerEventId_key"
  ON "WorkflowExecution"("workflowId", "triggerEventId");

CREATE INDEX IF NOT EXISTS "WorkflowExecution_organizationId_startedAt_idx"
  ON "WorkflowExecution"("organizationId", "startedAt");

ALTER TABLE "WorkflowExecutionStep"
  ADD COLUMN IF NOT EXISTS "stepOrder" INTEGER NOT NULL DEFAULT 0;
