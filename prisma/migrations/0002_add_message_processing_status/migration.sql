-- AlterEnum
-- Additive safe migration adding PROCESSING state to MessageStatus enum
ALTER TYPE "MessageStatus" ADD VALUE IF NOT EXISTS 'PROCESSING';
