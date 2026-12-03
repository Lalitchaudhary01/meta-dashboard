-- Phase 8: Additive indexes for organization-scoped date-range analytics and reporting
CREATE INDEX IF NOT EXISTS "Contact_organizationId_deletedAt_createdAt_idx"
  ON "Contact"("organizationId", "deletedAt", "createdAt");

CREATE INDEX IF NOT EXISTS "Conversation_organizationId_createdAt_idx"
  ON "Conversation"("organizationId", "createdAt");

CREATE INDEX IF NOT EXISTS "Message_organizationId_createdAt_idx"
  ON "Message"("organizationId", "createdAt");

CREATE INDEX IF NOT EXISTS "Message_organizationId_type_createdAt_idx"
  ON "Message"("organizationId", "type", "createdAt");

CREATE INDEX IF NOT EXISTS "MessageStatusEvent_messageId_status_createdAt_idx"
  ON "MessageStatusEvent"("messageId", "status", "createdAt");

CREATE INDEX IF NOT EXISTS "CampaignRecipient_campaignId_sentAt_idx"
  ON "CampaignRecipient"("campaignId", "sentAt");
