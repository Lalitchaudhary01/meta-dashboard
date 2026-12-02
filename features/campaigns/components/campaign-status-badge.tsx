import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import type { CampaignStatus } from "@/types/crm";

const CAMPAIGN_TONE: Record<CampaignStatus, StatusTone> = {
  Draft: "neutral",
  Scheduled: "warning",
  Queued: "info",
  Processing: "info",
  Running: "info",
  Paused: "warning",
  Completed: "success",
  "Partially Failed": "warning",
  Failed: "danger",
  Cancelled: "neutral",
};

export function CampaignStatusBadge({ status }: { status: CampaignStatus }) {
  return <StatusBadge label={status} tone={CAMPAIGN_TONE[status]} />;
}
